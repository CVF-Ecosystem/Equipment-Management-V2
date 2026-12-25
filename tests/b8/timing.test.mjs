// B8, X06: the load the specification names, measured. 200 vehicles, one year of two Checklist submissions a
// day for each with every period closed, 5,000 tickets. Run alone for the limits; tests/run_all.py with more
// than one job sets V2_TEST_JOBS, and then the figures are reported and only three times the limit fails.
// node --test tests/b8/timing.test.mjs
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {after, before, test} from 'node:test';
import {deflateSync} from 'node:zlib';
import {build, store} from '../b6/checklist_books.mjs';
import {send, vn, world} from '../b6/checklist_lib.mjs';

const VEHICLES = 200, DAYS = 365, TICKETS = 5000;
const times = Number(process.env.V2_TEST_JOBS) > 1 ? 3 : 1;
const LIMIT = {answer: 10_000 * times, held: 500 * times, write: 1000 * times};
const QUERY = 'v2/report?from=2030-01-01&through=2030-12-31';
let app;

before(async () => { app = await world('report-time', vn('2031-01-05', '09:00')); }, {timeout: 400_000});
after(async () => { await app?.close(); }, {timeout: 120_000});

const later = ms => new Promise(resolve => setTimeout(resolve, ms));

// Sends the report and, until its last byte is here, keeps asking the server the smallest thing it can answer:
// the longest wait for that is how long the server was held by one piece of work.
async function measured(token, meanwhile) {
  let running = true, held = 0;
  const probe = (async () => {
    while (running) {
      const asked = performance.now();
      await (await fetch(app.server.base + 'health/live')).arrayBuffer();
      held = Math.max(held, performance.now() - asked);
      await later(20);
    }
  })();
  const started = performance.now();
  let done = false;
  const answer = fetch(app.server.base + QUERY, {headers: {Authorization: 'Bearer ' + token}}).then(async response => {
    const bytes = await response.arrayBuffer();
    done = true;
    return {status: response.status, bytes, ms: performance.now() - started};
  });
  const other = meanwhile && await meanwhile(() => done);
  const result = await answer;
  running = false;
  await probe;
  return {...result, held, other, body: JSON.parse(Buffer.from(result.bytes))};
}

test('X06: 200 vehicles and a year are answered in time, without holding the server or a submission', {timeout: 300_000},
  async () => {
    const first = vn('2030-01-01', '06:00');
    // One vehicle that is written to meanwhile has its book whole, entries and all; the others only the saved
    // state, which is all the report reads.
    const writer = await app.vehicle('T0');
    const stay = async code => (await app.rows(`SELECT COALESCE((SELECT CASE WHEN ends_ms IS NULL THEN starts_ms ELSE -1 END
      FROM life_period WHERE site = 'A' AND equipment = $1 ORDER BY starts_ms DESC LIMIT 1), 0) AS stay`, [code]))[0].stay;
    await store(app.db, writer, build(writer, DAYS, true, first));
    await app.db.query(`UPDATE checklist_book SET stay_ms = $2 WHERE equipment = $1`, [writer, await stay(writer)]);
    const template = build('TEMPLATE', DAYS, true, first);
    const text = JSON.stringify(template.saved);
    for (let number = 1; number < VEHICLES; number++) {
      const code = await app.vehicle('T' + number, null);
      await app.db.query(`INSERT INTO checklist_book(site, id, equipment, stay_ms, seq, state, latest_day, latest_value)
        VALUES ('A', $1, $2, $3, $4, $5, $6, $7)`, [randomBytes(16).toString('hex'), code, await stay(code),
        template.entries.length, deflateSync(text.replaceAll('"TEMPLATE"', JSON.stringify(code))), template.latest.day,
        template.latest.value]);
    }
    await app.db.query(`INSERT INTO repair(site, id, equipment, reporter, assignee, description, state, version,
        opened_ms, work, closed_ms)
      SELECT 'A', md5(n::text), 'T' || (n % $2::int), 'A-M', 'A-NV13', 'Phiếu số ' || n || ': thay ống dầu thủy lực bị rò',
        'CLOSED', 3, $3::bigint + n * $4::bigint, 'Đã thay ống dầu và kiểm tra áp suất', $3::bigint + n * $4::bigint + 5400000
      FROM generate_series(0, $1::int - 1) n`, [TICKETS, VEHICLES, first, Math.floor((DAYS - 1) * 86_400_000 / TICKETS)]);
    await app.db.query('ANALYZE');

    const token = await app.signIn('A-M');
    await app.signIn('A-NV11');
    // The same submission with nothing else going on, to read the one below against.
    let started = performance.now();
    await app.submit(writer, '2031-01-04', '06:10', '9999998.000');
    console.log(`a submission alone ${Math.round(performance.now() - started)} ms`);
    const runs = [];
    for (const label of ['first', 'second']) {
      const result = await measured(token, label === 'second' ? async finished => {
        await later(1000);
        const started = performance.now();
        await app.submit(writer, '2031-01-05', '06:10', '9999999.000');
        return {ms: performance.now() - started, during: !finished()};
      } : null);
      assert.equal(result.status, 200, JSON.stringify(result.body).slice(0, 300));
      runs.push(result);
      console.log(`${label}: answer ${Math.round(result.ms)} ms, ${(result.bytes.byteLength / 1e6).toFixed(1)} MB, ` +
        `server held ${Math.round(result.held)} ms at most` +
        (result.other ? `, a submission meanwhile ${Math.round(result.other.ms)} ms` : '') +
        ` (limits x${times}: ${LIMIT.answer}, ${LIMIT.held}, ${LIMIT.write} ms)`);
    }
    // Four reports at once: they share the machine, but somebody writing waits no longer for it.
    const four = Array.from({length: 4}, () => send(app.server.base, QUERY, token));
    await later(1000);
    started = performance.now();
    await app.submit(writer, '2031-01-05', '06:20', '9999999.500');
    const beside = performance.now() - started;
    const statuses = (await Promise.all(four)).map(answer => answer.status);
    console.log(`beside four reports: a submission ${Math.round(beside)} ms, answers ${statuses}`);
    // The load is the one asked for, and every figure of it was worked out.
    const {body} = runs[0];
    const rows = body.hours.rows.filter(row => /^T\d+$/.test(row.equipment));
    assert.equal(rows.length, VEHICLES);
    assert.deepEqual([rows.every(row => row.total !== null && row.periods === DAYS - 1 && row.closed === DAYS - 2),
      body.repairs.tickets.length], [true, TICKETS]);
    assert.equal(runs[1].other.during, true, 'the submission did not fall within the report');
    for (const run of runs) {
      assert.ok(run.ms <= LIMIT.answer, `answered in ${run.ms} ms`);
      assert.ok(run.held <= LIMIT.held, `the server was held ${run.held} ms`);
    }
    assert.ok(beside <= LIMIT.write, `beside four reports the submission took ${beside} ms`);
    assert.ok(runs[1].other.ms <= LIMIT.write, `the submission took ${runs[1].other.ms} ms`);
  });
