// A book of many days written directly into the database, shared by the tests that need long histories: the
// five-year measurements of the Checklist and the timing of the report.
import {randomBytes} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {DAY, HOUR} from './checklist_lib.mjs';

export const hundredths = milli => Math.floor(milli / 1000) + '.' + String(milli % 1000).padStart(3, '0');
const readingId = n => 'R' + String(n).padStart(10, '0');

// The saved state that receiving the readings one by one (and closing each day the day after) arrives at,
// built directly: playing five years through platform/b7 takes several minutes. A small case is compared
// in checklist_data.test.mjs with the real thing, so the shape cannot drift.
export function build(asset, days, close, first) {
  const readings = [], current = [], events = [], receipts = [], history = [];
  const answers = ['Q1', 'Q2', 'Q3', 'Q4'].map(id => ({id, value: 'Đạt'}));
  const entries = [];
  let value = 1_000_000, count = 0, previous = null;
  for (let day = 0; day < days; day++) {
    for (const hour of [0, 9]) {
      count++;
      value += 4000 + (count % 7) * 125;
      const ms = first + day * DAY + hour * HOUR, id = readingId(count);
      readings.push({site: 'A', asset, id, at: new Date(ms).toISOString(), value: hundredths(value), valid: true});
      entries.push({seq: count, kind: 'SUBMISSION', actor: 'A-NV11', at: ms, reading: id,
        data: {formVersion: 1, answers, missing: [], meter: hundredths(value), meterChanged: false}});
      if (hour) continue;
      const date = new Date(ms + 7 * HOUR).toISOString().slice(0, 10);
      const point = {id, ms, day: date, milli: value, replaced: false};
      const row = {start: previous, end: point, day: date, hours: previous ? hundredths(value - previous.milli) : null,
        reason: previous ? null : 'MISSING_START', over25: false, revision: 1, state: 'OPEN'};
      history.push(row);
      previous = point;
      if (close && row.start && day < days - 1) {
        const closedAt = ms + DAY, number = 2 * days + events.length + 1;
        const closed = {...row, revision: 2, state: 'CLOSED', closedBy: 'A-M', closedAt};
        current.push(closed);
        history.push(closed);
        events.push({action: 'LOCK', actor: 'A-M', at: closedAt, before: row, after: [closed]});
        receipts.push([JSON.stringify(['lock', 'A-M', String(number)]), JSON.stringify([date, 1]), events.length - 1]);
      } else current.push(row);
    }
  }
  events.forEach((event, index) => entries.push({seq: 2 * days + index + 1, kind: 'LOCK', actor: 'A-M', at: event.at,
    reading: null, data: {day: event.after[0].day, expectedRevision: 1}}));
  const saved = {scope: {site: 'A', asset}, conflicts: {anchor: null, confirmedAtAnchor: [], readings, groups: [],
    history: [], receipts: []}, meterRevision: count + 1, anchor: null, historicalReadings: [],
  frozen: {periods: [], conflicts: []}, meterDecisions: [], meterReceipts: [],
  state: {current, history, proposals: [], events, receipts}};
  return {saved, entries, latest: {day: previous.day, value: hundredths(previous.milli)}};
}

export async function store(db, equipment, built) {
  const id = randomBytes(16).toString('hex'), text = JSON.stringify(built.saved);
  await db.query(`INSERT INTO checklist_book(site, id, equipment, stay_ms, seq, state, latest_day, latest_value)
    VALUES ('A', $1, $2, 0, $3, $4, $5, $6)`,
  [id, equipment, built.entries.length, deflateSync(text), built.latest.day, built.latest.value]);
  const rows = built.entries.map(entry => ({site: 'A', book: id, seq: entry.seq, kind: entry.kind, actor: entry.actor,
    recorded_ms: entry.at, submission: entry.reading ? randomBytes(16).toString('hex') : null,
    at_ms: entry.reading ? entry.at : null, reading: entry.reading, data: entry.data}));
  await db.query(`INSERT INTO checklist_entry SELECT * FROM jsonb_populate_recordset(NULL::checklist_entry, $1::jsonb)`,
    [JSON.stringify(rows)]);
  return text.length;
}
