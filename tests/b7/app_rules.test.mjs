// What the application needed of platform/b7 and did not have: a mark on a stored reading, a replacement
// reported before 06:00, a summary of what waits, and a state that can be saved and loaded between requests.
// node --test tests/b7/app_rules.test.mjs
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {calculate} from '../../platform/b7/hours.mts';
import {Periods} from '../../platform/b7/periods.mts';

const scope = {site: 'A', asset: 'X'};
const manager = {id: 'M', site: 'A', role: 'manager', active: true};
const NOW = Date.parse('2030-04-01T00:00:00Z');
const day = number => '2030-03-' + String(number).padStart(2, '0');
const reading = (id, number, value, time = '06:10', replaced = false) =>
  ({...scope, id, at: `${day(number)}T${time}:00+07:00`, value, valid: true, ...(replaced && {replaced: true})});

// The same model saved as text and read back, the way the application keeps it between two requests.
const reload = model => Periods.load(JSON.parse(JSON.stringify(model.dump())));
const rows = model => model.view(manager).rows.map(row => [Number(row.day.slice(8)), row.hours ?? row.reason, row.state]);
const of = (...readings) => {
  let model = new Periods(scope);
  for (const item of readings) {
    model = reload(model);
    assert.ok(['ACCEPTED', 'HISTORICAL'].includes(model.receive(item).status), item.id);
  }
  return model;
};
const rowOf = (model, number) => model.view(manager).rows.find(row => row.day === day(number));
const lock = (model, number) => {
  assert.equal(model.lock(manager, {day: day(number), expectedRevision: rowOf(model, number).revision, key: 'lock' + number},
    NOW).status, 'SAVED');
};
const confirm = (model, elapsed, current, key = 'confirm') => {
  const issue = model.view(manager).meterIssue;
  return model.confirm(manager, {issue: issue.id, expectedRevision: issue.revision, key, reason: 'Thay', elapsed, current}, NOW);
};

test('a replacement reported before 06:00 holds the next daily point; an early reading without it changes nothing', () => {
  const plain = of(reading('R1', 1, '100.000'), reading('R2', 2, '50.000', '05:59'), reading('R3', 2, '101.000'));
  assert.deepEqual(rows(plain), [[1, 'MISSING_START', 'OPEN'], [2, '1.000', 'OPEN']]);
  assert.equal(plain.summary().review, false);

  const marked = of(reading('R1', 1, '100.000'), reading('R2', 2, '100.500', '05:00', true), reading('R3', 2, '101.000'));
  assert.deepEqual(rows(marked), [[1, 'MISSING_START', 'OPEN'], [2, 'REPLACED', 'OPEN']]);
  const summary = marked.summary();
  assert.deepEqual([summary.meter, summary.marks, summary.review, summary.latest, summary.last.id],
    [true, 1, true, null, 'R3']);
  // The early mark arriving after the daily point holds it all the same.
  const late = of(reading('R1', 1, '100.000'), reading('R3', 2, '101.000'), reading('R2', 2, '100.500', '05:00', true));
  assert.deepEqual(rows(late), rows(marked));
  assert.equal(confirm(marked, '1.000', '101.000').status, 'CONFIRMED');
  assert.equal(marked.summary().review, false);
});

test('the day and the 06:00 limit of an instant are those of the Vietnam time zone, in any year', () => {
  const zone = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', hourCycle: 'h23'});
  const instants = [];
  for (const year of [1945, 1960, 1975, 1976, 2000, 2028, 2030, 2100, 9998]) {
    for (const date of ['01-01', '02-28', '06-13', '12-31']) {
      const start = Date.parse(`${year}-${date}T00:00:00Z`);
      for (let hour = 0; hour < 24; hour++) instants.push(start + hour * 3_600_000 - 1, start + hour * 3_600_000);
    }
  }
  for (const ms of instants) {
    const {year, month, day: date, hour} = Object.fromEntries(zone.formatToParts(ms).map(part => [part.type, part.value]));
    const {periods} = calculate(scope, [{...scope, id: 'R1', at: new Date(ms).toISOString(), value: '1.000', valid: true}]);
    assert.deepEqual(periods.map(row => row.day), Number(hour) < 6 ? [] : [`${year}-${month}-${date}`], new Date(ms).toISOString());
  }
});

test('a mark with no daily point after it waits without a figure to confirm', () => {
  const model = of(reading('R1', 1, '100.000', '06:00'), reading('R2', 1, '3.000', '14:00', true));
  const summary = model.summary();
  assert.deepEqual([summary.meter, summary.marks, summary.review, summary.latest], [false, 1, true, null]);
  assert.equal(model.view(manager).meterIssue, null);
});

test('a mark on a stored reading holds what follows, and taking it back gives the same figures again', () => {
  let model = of(reading('R1', 1, '100.000'), reading('R2', 2, '101.000'), reading('R3', 3, '103.000'));
  const clean = rows(model);
  assert.deepEqual(clean.map(row => row[1]), ['MISSING_START', '1.000', '2.000']);
  assert.equal(model.mark(manager, 'R9', true).status, 'STALE', 'unknown reading');
  assert.equal(model.mark(manager, 'R2', false).status, 'STALE', 'not marked');
  for (const session of [{...manager, role: 'operator'}, {...manager, site: 'B'}, {...manager, active: false}]) {
    assert.equal(model.mark(session, 'R2', true).status, 'DENIED');
  }
  assert.deepEqual(rows(model), clean);
  assert.equal(model.mark(manager, 'R2', true).status, 'ACCEPTED');
  assert.equal(model.mark(manager, 'R2', true).status, 'STALE', 'already marked');
  model = reload(model);
  assert.deepEqual(rows(model).slice(1).map(row => row[1]), ['REPLACED', 'REPLACED']);
  assert.equal(model.view(manager).verifiedTotal, null);
  assert.equal(model.mark(manager, 'R2', false).status, 'ACCEPTED');
  model = reload(model);
  assert.deepEqual(rows(model), clean);
  assert.equal(model.summary().review, false);
});

test('a mark before a closed period leaves it as closed and offers only a proposal that cannot be approved', () => {
  let model = of(reading('R1', 1, '100.000'), reading('R2', 2, '101.000'), reading('R3', 3, '103.000'));
  lock(model, 2);
  assert.equal(model.mark(manager, 'R2', true).status, 'ACCEPTED');
  model = reload(model);
  assert.deepEqual(rows(model), [[1, 'MISSING_START', 'OPEN'], [2, '1.000', 'CLOSED'], [3, 'REPLACED', 'OPEN']]);
  const [proposal] = model.view(manager).proposals;
  assert.deepEqual([proposal.state, proposal.blocked, model.summary().proposals], ['PENDING', true, 1]);
  assert.equal(model.decide(manager, {proposal: proposal.id, expectedRevision: proposal.revision, key: 'a',
    action: 'APPROVE', reason: 'Thử'}, NOW).status, 'BLOCKED');
  assert.equal(model.mark(manager, 'R2', false).status, 'ACCEPTED');
  assert.deepEqual([model.summary().review, model.view(manager).verifiedTotal], [false, '3.000']);
});

test('a mark in a group of equal instants opens the decided group again', () => {
  const model = of(reading('R1', 1, '100.000'), reading('R2', 2, '101.000'), reading('R3', 2, '4.000', '06:10', true));
  let [issue] = model.view(manager).issues;
  assert.equal(issue.state, 'OPEN');
  assert.equal(model.resolve(manager, {issue: issue.id, expectedRevision: issue.revision, key: 'r', action: 'SELECT',
    selectedId: 'R2', reason: 'Chọn'}, NOW).status, 'RESOLVED');
  assert.deepEqual(rows(model).map(row => row[1]), ['MISSING_START', 'REPLACED']);
  const decided = model.view(manager).issues[0].revision;
  assert.equal(reload(model).mark(manager, 'R3', false).status, 'ACCEPTED');
  assert.equal(model.mark(manager, 'R3', false).status, 'ACCEPTED');
  [issue] = model.view(manager).issues;
  assert.deepEqual([issue.state, issue.revision > decided], ['OPEN', true]);
});

test('what a confirmation settled cannot be marked or unmarked; a later reading of that instant can', () => {
  let model = of(reading('R1', 1, '100.000'), reading('R2', 2, '101.000', '06:10', true));
  assert.equal(confirm(model, '8.000', '101.000').status, 'CONFIRMED');
  model = reload(model);
  assert.equal(model.mark(manager, 'R1', true).status, 'SETTLED', 'before the anchor');
  assert.equal(model.mark(manager, 'R2', false).status, 'SETTLED', 'confirmed at the anchor');
  assert.equal(model.receive(reading('R0', 1, '99.000', '12:00', true)).status, 'HISTORICAL');
  assert.equal(model.mark(manager, 'R0', false).status, 'SETTLED', 'historical');
  assert.equal(model.receive(reading('R4', 2, '101.000')).status, 'ACCEPTED');
  assert.equal(model.mark(manager, 'R4', true).status, 'ACCEPTED');
  assert.equal(model.summary().review, true);
});

test('the receipts of closing and deciding are still found after saving', () => {
  let model = of(reading('R1', 1, '100.000'), reading('R3', 3, '125.000'));
  const close = {day: day(3), expectedRevision: rowOf(model, 3).revision, key: 'close'};
  assert.equal(model.lock(manager, close, NOW).status, 'SAVED');
  model = reload(model);
  assert.equal(model.lock(manager, close, NOW).status, 'REPLAY');
  assert.equal(model.receive(reading('R2', 2, '110.000')).status, 'ACCEPTED');
  const [proposal] = model.view(manager).proposals;
  const approve = {proposal: proposal.id, expectedRevision: proposal.revision, key: 'yes', action: 'APPROVE', reason: 'Đúng'};
  assert.equal(model.decide(manager, approve, NOW).status, 'SAVED');
  model = reload(model);
  assert.equal(model.decide(manager, approve, NOW).status, 'REPLAY');
});

// A long run of everything a site can do to one vehicle, in an order fixed by the seed. The model that is
// saved and read back before every step must stay equal, answer for answer, to the one that never is.
test('saving and loading between any two steps changes nothing, over many mixed histories', () => {
  const reached = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    let state = seed;
    const next = limit => {
      state = (state * 48271) % 2147483647;
      return state % limit;
    };
    const straight = new Periods(scope);
    let saved = new Periods(scope), count = 0, meter = 100_000;
    for (let step = 0; step < 60; step++) {
      const view = straight.view(manager);
      const kind = next(10);
      let run = null, name = 'receive';
      if (kind === 5 && count) {
        const id = 'R' + String(1 + next(count)).padStart(3, '0'), flag = next(2) === 0;
        name = 'mark';
        run = model => model.mark(manager, id, flag);
      } else if (kind === 6 && view.issues.length) {
        const issue = view.issues[next(view.issues.length)];
        const exclude = next(4) === 0;
        const request = {issue: issue.id, expectedRevision: issue.revision, key: 'r' + step, reason: 'x',
          action: exclude ? 'EXCLUDE_ALL' : 'SELECT', ...(!exclude && {selectedId: issue.candidates[0].id})};
        name = 'resolve';
        run = model => model.resolve(manager, request, NOW + step);
      } else if (kind === 7 && view.meterIssue && straight.summary().last) {
        const value = straight.summary().last.milli;
        const request = {issue: view.meterIssue.id, expectedRevision: view.meterIssue.revision, key: 'm' + step,
          reason: 'x', elapsed: '1.000', current: (value / 1000).toFixed(3)};
        name = 'confirm';
        run = model => model.confirm(manager, request, NOW + step);
      } else if (kind === 8 && view.rows.length) {
        const row = view.rows[next(view.rows.length)];
        name = 'lock';
        run = model => model.lock(manager, {day: row.day, expectedRevision: row.revision, key: 'l' + step}, NOW + step);
      } else if (kind === 9 && view.proposals.some(item => item.state === 'PENDING')) {
        const proposal = view.proposals.find(item => item.state === 'PENDING');
        const action = next(2) ? 'APPROVE' : 'REJECT';
        name = 'decide';
        run = model => model.decide(manager, {proposal: proposal.id, expectedRevision: proposal.revision, key: 'd' + step,
          action, reason: 'x'}, NOW + step);
      } else {
        const id = 'R' + String(++count).padStart(3, '0');
        meter += next(3000);
        const value = ((meter - (next(12) === 0 ? 5000 : 0)) / 1000).toFixed(3);
        const item = reading(id, 1 + next(12), value, ['05:00', '06:00', '06:00', '06:10', '14:00'][next(5)], next(15) === 0);
        run = model => model.receive(item);
      }
      saved = reload(saved);
      const expected = run(straight), got = run(saved);
      assert.equal(got.status, expected.status, `seed ${seed} step ${step} ${name}`);
      reached.add(`${name} ${expected.status}`);
      assert.deepEqual(saved.summary(), straight.summary(), `seed ${seed} step ${step}`);
    }
    assert.equal(JSON.stringify(saved.dump()), JSON.stringify(straight.dump()), `seed ${seed}`);
    assert.deepEqual(saved.view(manager), straight.view(manager), `seed ${seed}`);
  }
  for (const needed of ['receive ACCEPTED', 'receive HISTORICAL', 'mark ACCEPTED', 'mark SETTLED', 'resolve RESOLVED',
    'confirm CONFIRMED', 'lock SAVED', 'decide SAVED']) assert.ok(reached.has(needed), needed);
});

const tsc = fileURLToPath(new URL('../../platform/b3/node_modules/typescript/bin/tsc', import.meta.url));

test('the types of platform/b7 are checked: the application runs these files without compiling them',
  {skip: !existsSync(tsc) && 'the packages of platform/b3 are not installed'}, () => {
    const config = fileURLToPath(new URL('../../platform/b7/tsconfig.json', import.meta.url));
    const result = spawnSync(process.execPath, [tsc, '-p', config], {encoding: 'utf8', windowsHide: true});
    assert.equal(result.status, 0, result.stdout);
  });
