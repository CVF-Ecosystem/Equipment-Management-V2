// The part of platform/b7 the application uses, and the book each vehicle keeps of it. The rules stay in
// platform/b7: Node 24 runs those files as they are, and platform/b7/tsconfig.json checks their types.
import { join } from 'node:path';
import { promisify } from 'node:util';
import { deflate, inflateSync } from 'node:zlib';
import type { PoolClient } from 'pg';
import { id, requireInput } from './http';
import type { User } from './http';

export type Hold = 'CONFLICT' | 'DECREASE' | 'REPLACED';
export type Point = { id: string; ms: number; day: string; milli: number; replaced: boolean };
export type Row = { start: Point | null; end: Point | null; day: string; hours: string | null;
  reason: Hold | 'MISSING_START' | null; over25: boolean };
export type Version = Row & { revision: number; state: 'OPEN' | 'CLOSED'; closedBy?: string; closedAt?: number };
export type Proposal = { id: string; day: string; revision: number; state: 'PENDING' | 'SUPERSEDED' | 'APPROVED' | 'REJECTED';
  old: Version; proposed: Row[]; delta: string | null; blocked: boolean };
export type Reading = { site: string; asset: string; id: string; at: string; value: string; valid: boolean; replaced?: boolean };
export type Issue = { id: string; at: string; day: string; revision: number; state: 'OPEN' | 'RESOLVED';
  candidates: { id: string; value: string }[] };
export type MeterDecision = { issue: string; revision: number; actor: string; recorded: number; reason: string;
  elapsed: string; current: string; anchor: string };
export type Saved = {
  scope: { site: string; asset: string };
  conflicts: { anchor: Point | null; confirmedAtAnchor: string[]; readings: Reading[];
    groups: [number, { issue: Issue; resolution?: { select: string | null } }][] };
  historicalReadings: Reading[];
  meterDecisions: MeterDecision[];
  state: { current: Version[]; proposals: Proposal[] };
};
export type Session = { id: string; site: string; role: string; active: boolean };
export type MeterIssue = { id: string; revision: number; reason: Hold };
export type Summary = { conflicts: number; meter: boolean; meterIssue: MeterIssue | null; marks: number; proposals: number; review: boolean;
  latest: Point | null; last: Point | null; since: Point | null };
export type Range = { from: string; through: string };

export interface Model {
  receive(reading: Reading): { status: string };
  mark(session: Session, reading: string, marked: boolean): { status: string };
  resolve(session: Session, request: object, now: number): { status: string; decision?: { revision: number } };
  confirm(session: Session, request: object, now: number): { status: string; decision?: MeterDecision };
  lock(session: Session, request: object, now: number): { status: string; event?: { after: Version[] } };
  decide(session: Session, request: object, now: number): { status: string };
  view(session: Session, range?: Range): { status: string; rows: Version[]; verifiedTotal: string | null;
    needsReconciliation: boolean; proposals: Proposal[];
    meterIssue: MeterIssue | null };
  summary(): Summary;
  dump(): Saved;
}

const calculation = (file: string) => require(join(__dirname, '..', '..', 'b7', file));
const { Periods } = calculation('periods.mts') as {
  Periods: { new (scope: { site: string; asset: string }): Model; load(saved: Saved): Model };
};
export const { normalizeAnswers } = calculation('sources.mts') as {
  normalizeAnswers(form: { questions: readonly { id: string; required: boolean }[] },
    rows: readonly { question: string; value: string | null }[], imported: boolean):
    { answers: { question: string; value: string | null }[]; missing: string[] } | null;
};

export const hours = (milli: number) => Math.floor(milli / 1000) + '.' + String(milli % 1000).padStart(3, '0');
// Leading zeros, so that of two equal readings at one instant the one received first stays the daily point.
export const readingId = (seq: number) => 'R' + String(seq).padStart(10, '0');

// W01. Whether one stored reading entered the calculation, waits for a manager, or is not used.
export function calculationOf(saved: Saved | null, reading: string | null) {
  const told = (result: 'CALCULATED' | 'HELD' | 'UNUSED', reason: string | null = null) =>
    ({ calculation: result, calculationReason: reason });
  if (reading === null) return told('UNUSED', 'NO_METER');
  if (!saved) return told('UNUSED', 'NOT_DAILY');
  if (saved.historicalReadings.some(item => item.id === reading)) return told('HELD', 'HISTORICAL');
  const { conflicts, state } = saved;
  // The reading of every meter confirmation, not only the newest: the periods after it count from it.
  if (saved.meterDecisions.some(decision => decision.anchor === reading)) return told('CALCULATED');
  if (conflicts.groups.some(([, group]) => group.issue.state === 'OPEN' &&
      group.issue.candidates.some(candidate => candidate.id === reading))) return told('HELD', 'CONFLICT');
  const raw = conflicts.readings.find(item => item.id === reading);
  if (raw?.replaced && !conflicts.confirmedAtAnchor.includes(reading) &&
      (!conflicts.anchor || Date.parse(raw.at) >= conflicts.anchor.ms)) return told('HELD', 'REPLACED');
  const end = state.current.find(row => row.end?.id === reading);
  // A daily point passed over by a later meter confirmation keeps its held period, but nothing waits for it.
  if (end && (end.reason === 'REPLACED' || end.reason === 'DECREASE') && conflicts.anchor && end.end!.ms < conflicts.anchor.ms) {
    return told('UNUSED', 'METER_CHANGED');
  }
  if (end) return end.reason && end.reason !== 'MISSING_START' ? told('HELD', end.reason) : told('CALCULATED');
  if (state.current.some(row => row.start?.id === reading)) return told('CALCULATED');
  if (state.proposals.some(proposal => proposal.state === 'PENDING' &&
      proposal.proposed.some(row => row.start?.id === reading || row.end?.id === reading))) return told('HELD', 'PROPOSAL');
  // Readings before 06:00 are never daily points; neither is a later one of the same day.
  const early = raw && new Date(Date.parse(raw.at) + 7 * 3_600_000).getUTCHours() < 6;
  return told('UNUSED', early ? 'BEFORE_06' : 'NOT_DAILY');
}

export type Book = { id: string; equipment: string; stayMs: number; seq: number; state: Buffer | null };

const bookColumns = 'id, equipment, stay_ms::double precision AS "stayMs", seq, state';

// W06. When the vehicle's present stay at this site began, 0 for one that never moved, null once it left.
export async function currentStay(db: PoolClient, site: string, equipment: string) {
  const { rows: [period] } = await db.query<{ starts: number; open: boolean }>(`SELECT starts_ms::double precision AS starts,
    ends_ms IS NULL AS open FROM life_period WHERE site = $1 AND equipment = $2 ORDER BY starts_ms DESC LIMIT 1`,
  [site, equipment]);
  if (!period) return 0;
  return period.open ? period.starts : null;
}

export async function listBooks(db: PoolClient, site: string, equipment: string) {
  return (await db.query<{ id: string; stayMs: number }>(`SELECT id, stay_ms::double precision AS "stayMs"
    FROM checklist_book WHERE site = $1 AND equipment = $2 ORDER BY stay_ms DESC`, [site, equipment])).rows;
}

export async function readBook(db: PoolClient, site: string, equipment: string, book: string) {
  const { rows: [found] } = await db.query<Book>(`SELECT ${bookColumns} FROM checklist_book
    WHERE site = $1 AND equipment = $2 AND id = $3`, [site, equipment, book]);
  return found;
}

// Locks the book of one stay, creating it first when asked, and refuses one whose saved state does not
// belong to its last entry: nothing is written on top of a book that does not add up.
export async function lockBook(db: PoolClient, site: string, equipment: string, stayMs: number, create: boolean) {
  if (create) {
    await db.query(`INSERT INTO checklist_book(site, id, equipment, stay_ms) VALUES ($1, $2, $3, $4)
      ON CONFLICT (site, equipment, stay_ms) DO NOTHING`, [site, id(), equipment, stayMs]);
  }
  const { rows: [book] } = await db.query<Book>(`SELECT ${bookColumns} FROM checklist_book
    WHERE site = $1 AND equipment = $2 AND stay_ms = $3 FOR UPDATE`, [site, equipment, stayMs]);
  if (!book) return undefined;
  // A separate statement: it must see what a writer committed while this one waited for the row.
  const { rows: [{ last }] } = await db.query<{ last: number }>(
    'SELECT COALESCE(max(seq), 0)::integer AS last FROM checklist_entry WHERE site = $1 AND book = $2', [site, book.id]);
  requireInput(last === book.seq, 409, 'BOOK_MISMATCH');
  return book;
}

// Some years of readings are megabytes of JSON, and a tenth of that compressed. Sending them to and from the
// database as they are took a good part of the time of every write.
const compress = promisify<string, { level: number }, Buffer>(deflate);
export const savedState = (book: Pick<Book, 'state'> | undefined): Saved | null =>
  book?.state ? JSON.parse(inflateSync(book.state).toString()) : null;

// The model takes over the saved state it is given: beside a model that writes, do not use that state again.
export function openModel(site: string, equipment: string, saved: Saved | null): Model {
  if (!saved) return new Periods({ site, asset: equipment });
  requireInput(saved.scope.site === site && saved.scope.asset === equipment, 409, 'BOOK_MISMATCH');
  return Periods.load(saved);
}

type Entry = { kind: 'SUBMISSION' | 'MARK' | 'RESOLVE' | 'METER' | 'LOCK' | 'DECIDE'; recordedMs: number; data: object;
  submission?: string; atMs?: number; reading?: string | null };

// Adds the next entry and, when the calculation changed, saves the state that goes with it and returns it.
export async function append(db: PoolClient, user: User, book: Book, entry: Entry, model: Model | null) {
  const seq = book.seq + 1;
  await db.query(`INSERT INTO checklist_entry(site, book, seq, kind, actor, recorded_ms, submission, at_ms, reading, data)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`, [user.site, book.id, seq, entry.kind, user.member,
    entry.recordedMs, entry.submission ?? null, entry.atMs ?? null, entry.reading ?? null, entry.data]);
  if (!model) {
    await db.query('UPDATE checklist_book SET seq = $3 WHERE site = $1 AND id = $2', [user.site, book.id, seq]);
    return null;
  }
  const summary = model.summary(), saved = model.dump();
  await db.query(`UPDATE checklist_book SET seq = $3, state = $4, conflicts = $5, meter = $6, marks = $7, proposals = $8,
    latest_day = $9, latest_value = $10 WHERE site = $1 AND id = $2`, [user.site, book.id, seq,
    await compress(JSON.stringify(saved), { level: 1 }), summary.conflicts, summary.meter, summary.marks, summary.proposals,
    summary.latest?.day ?? null, summary.latest ? hours(summary.latest.milli) : null]);
  return saved;
}

export async function priorWrite(db: PoolClient, user: User, key: string, fingerprint: string) {
  const { rows: [prior] } = await db.query<{ fingerprint: string; response: object }>(`SELECT fingerprint, response
    FROM checklist_request WHERE site = $1 AND actor = $2 AND request_key = $3`, [user.site, user.member, key]);
  if (prior) requireInput(prior.fingerprint === fingerprint, 409, 'KEY_REUSED');
  return prior?.response;
}

export async function storeWrite(db: PoolClient, user: User, key: string, fingerprint: string, response: object) {
  await db.query(`INSERT INTO checklist_request(site, actor, request_key, fingerprint, response)
    VALUES ($1, $2, $3, $4, $5)`, [user.site, user.member, key, fingerprint, response]);
}
