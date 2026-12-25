// W04 and W05: what a manager reads from a vehicle's book and decides in it. Each decision is one operation
// of platform/b7 on the saved state, stored with its entry and, for a meter change, with the schedules.
import type { PoolClient } from 'pg';
import { count, dayRange, exactly, hoursText, queryOf, reasonText } from './checklist';
import { append, currentStay, hours, listBooks, lockBook, openModel, priorWrite, readBook, savedState,
  storeWrite } from './checklist-model';
import type { Book, Model, Point, Range, Row, Saved, Session, Version } from './checklist-model';
import { meterChanged, vietnamDate } from './cycle';
import { hash, identifier, Rejected, requireInput } from './http';
import type { Result, User } from './http';
import { ensureSessionCurrent } from './identity';
import { memberNames } from './names';
import { lockRequest } from './requests';
import { now } from './runtime';

export type Action = 'MARK' | 'RESOLVE' | 'METER' | 'LOCK' | 'DECIDE';
export type Decision = { book: string; reason: string } & Record<string, unknown>;

const FIELDS: Record<Action, [string[], string[]]> = {
  MARK: [['book', 'marked', 'reason'], []],
  RESOLVE: [['book', 'expectedRevision', 'action', 'reason'], ['selected']],
  METER: [['book', 'issue', 'expectedRevision', 'elapsed', 'current', 'reason'], []],
  LOCK: [['book', 'expectedRevision'], []],
  DECIDE: [['book', 'expectedRevision', 'action', 'reason'], []],
};

export function parseDecision(action: Action, data: Record<string, unknown>): Decision {
  exactly(data, ...FIELDS[action]);
  requireInput(identifier(data.book));
  if (action === 'MARK') requireInput(typeof data.marked === 'boolean');
  else requireInput(count(data.expectedRevision, 0));
  if (action === 'RESOLVE') {
    requireInput(data.action === 'SELECT' ? identifier(data.selected)
      : data.action === 'EXCLUDE_ALL' && data.selected === undefined);
  }
  if (action === 'DECIDE') requireInput(data.action === 'APPROVE' || data.action === 'REJECT');
  if (action === 'METER') {
    requireInput(typeof data.issue === 'string' && data.issue.length >= 1 && data.issue.length <= 500);
    requireInput(hoursText(data.elapsed) && hoursText(data.current));
  }
  // Closing a period confirms what is on screen and needs no reason.
  return { ...data, book: data.book, reason: action === 'LOCK' ? '' : reasonText(data.reason) };
}

const REFUSED: Record<string, [number, string]> = {
  STALE: [409, 'STALE'], BLOCKED: [409, 'BLOCKED'], CONFLICT: [409, 'CONFLICT_OPEN'], SETTLED: [409, 'SETTLED'],
};

function done(status: string, wanted: string, invalid = 'INVALID') {
  if (status === wanted) return;
  const [code, name] = REFUSED[status] ?? [status === 'INVALID' && invalid !== 'INVALID' ? 409 : 400, invalid];
  throw new Rejected(code, name);
}

type Done = { status: number; body: object; entry: object };

// One decision applied to the model; returns what goes into the entry and back to the manager.
async function apply(db: PoolClient, user: User, model: Model, equipment: string, book: Book, action: Action,
  target: string | null, data: Decision, timestamp: number, cycleInstalled: boolean): Promise<Done> {
  const session = { id: user.member, site: user.site, role: 'manager', active: true };
  // The model keeps its own receipts; the entry number makes each key new.
  const key = String(book.seq + 1);
  const { reason } = data;
  const revision = data.expectedRevision as number;
  if (action === 'MARK') {
    const { rows: [submission] } = await db.query<{ reading: string | null }>(
      'SELECT reading FROM checklist_entry WHERE site = $1 AND book = $2 AND submission = $3', [user.site, book.id, target]);
    requireInput(submission, 404, 'NOT_FOUND');
    requireInput(submission.reading !== null, 409, 'NO_READING');
    const marked = data.marked as boolean;
    done(model.mark(session, submission.reading, marked).status, 'ACCEPTED');
    return { status: 201, body: { submission: target, marked },
      entry: { submission: target, reading: submission.reading, marked, reason } };
  }
  if (action === 'RESOLVE') {
    const selected = data.selected as string | undefined;
    const result = model.resolve(session, { issue: target, key, expectedRevision: revision, reason,
      action: data.action, ...(selected !== undefined && { selectedId: selected }) }, timestamp);
    done(result.status, 'RESOLVED');
    return { status: 201, body: { issue: target, revision: result.decision!.revision, state: 'RESOLVED' },
      entry: { issue: target, expectedRevision: revision, action: data.action, selected: selected ?? null, reason } };
  }
  if (action === 'METER') {
    const { issue, elapsed, current } = data as unknown as { issue: string; elapsed: string; current: string };
    const result = model.confirm(session, { issue, key, expectedRevision: revision, reason, elapsed, current }, timestamp);
    // With the shape checked above, the model refuses only a figure that is not the newest daily point.
    done(result.status, 'CONFIRMED', 'METER_VALUE');
    const cause = { source: 'CHECKLIST', book: book.id, issue, elapsed, current };
    const schedules = cycleInstalled ? await meterChanged(db, user, equipment, timestamp, reason, cause) : 0;
    return { status: 201, body: { confirmed: true, revision: result.decision!.revision, schedules },
      entry: { issue, expectedRevision: revision, elapsed, current, reason } };
  }
  if (action === 'LOCK') {
    const result = model.lock(session, { day: target, key, expectedRevision: revision }, timestamp);
    done(result.status, 'SAVED');
    const [closed] = result.event!.after;
    return { status: 200, body: { day: closed.day, revision: closed.revision, state: closed.state,
      closedBy: closed.closedBy, closedMs: closed.closedAt }, entry: { day: target, expectedRevision: revision } };
  }
  const result = model.decide(session, { proposal: target, key, expectedRevision: revision, action: data.action, reason },
    timestamp);
  done(result.status, 'SAVED');
  return { status: 201, body: { proposal: target, state: data.action === 'APPROVE' ? 'APPROVED' : 'REJECTED' },
    entry: { proposal: target, expectedRevision: revision, action: data.action, reason } };
}

export async function decideInBook(db: PoolClient, user: User, equipment: string, action: Action, target: string | null,
  data: Decision, key: string, cycleInstalled: boolean): Promise<Result> {
  requireInput(identifier(equipment), 404, 'NOT_FOUND');
  await lockRequest(db, user, 'checklist', key);
  const { rows: [vehicle] } = await db.query<{ lifecycle: string }>(
    'SELECT lifecycle FROM equipment WHERE site = $1 AND id = $2 FOR SHARE', [user.site, equipment]);
  requireInput(vehicle, 404, 'NOT_FOUND');
  const stay = await currentStay(db, user.site, equipment);
  const book = stay === null ? undefined : await lockBook(db, user.site, equipment, stay, false);
  await ensureSessionCurrent(db, user);
  const timestamp = now();
  const fingerprint = hash(JSON.stringify([action, equipment, target, Object.entries(data).sort()]));
  const prior = await priorWrite(db, user, key, fingerprint);
  if (prior) return { status: 200, body: prior };
  // W06. A vehicle that left or was retired, and the book of an earlier stay, can only be read.
  requireInput(vehicle.lifecycle === 'ACTIVE' && stay !== null, 409, 'READ_ONLY');
  if (!book || book.id !== data.book) {
    const earlier = await readBook(db, user.site, equipment, data.book);
    requireInput(!earlier, 409, 'READ_ONLY');
    throw new Rejected(409, 'STALE');
  }
  const model = openModel(user.site, equipment, savedState(book));
  const result = await apply(db, user, model, equipment, book, action, target, data, timestamp, cycleInstalled);
  await append(db, user, book, { kind: action, recordedMs: timestamp, data: result.entry }, model);
  const body = { book: book.id, ...result.body };
  await storeWrite(db, user, key, fingerprint, body);
  return { status: result.status, body };
}

// The vehicle, its books and the one asked for: that of the present stay, or the last one once it left.
async function openBook(db: PoolClient, user: User, equipment: string, params: URLSearchParams) {
  requireInput(identifier(equipment), 404, 'NOT_FOUND');
  const { rows: [vehicle] } = await db.query<{ code: string; lifecycle: string }>(
    'SELECT code, lifecycle FROM equipment WHERE site = $1 AND id = $2', [user.site, equipment]);
  requireInput(vehicle, 404, 'NOT_FOUND');
  const stay = await currentStay(db, user.site, equipment);
  const books = await listBooks(db, user.site, equipment);
  const current = stay === null ? undefined : books.find(item => item.stayMs === stay);
  const asked = params.get('book');
  requireInput(asked === null || identifier(asked), 404, 'NOT_FOUND');
  const wanted = asked ?? (stay === null ? books[0]?.id : current?.id);
  const book = wanted === undefined ? undefined : await readBook(db, user.site, equipment, wanted);
  requireInput(wanted === undefined || book, 404, 'NOT_FOUND');
  const writable = vehicle.lifecycle === 'ACTIVE' && !!book && book.id === current?.id;
  const view = { equipment, code: vehicle.code, lifecycle: vehicle.lifecycle, book: book?.id ?? null, writable,
    books: books.map(item => ({ id: item.id, stayMs: item.stayMs, current: item.id === current?.id })) };
  // Five years of readings are megabytes: parsed once, for the views and the model, which only read them here.
  const saved = savedState(book);
  return { view, book, saved, model: openModel(user.site, equipment, saved), writable };
}

export const manager = (user: User) => ({ id: user.member, site: user.site, role: 'manager', active: true });

// Which submission each reading of a book came from.
async function sources(db: PoolClient, user: User, book: Book | undefined, readings: (string | null | undefined)[]) {
  const wanted = [...new Set(readings.filter((reading): reading is string => !!reading))];
  const found = new Map<string, { submission: string; operator: string; receivedMs: number; atMs: number }>();
  if (!book || !wanted.length) return found;
  const { rows } = await db.query<{ reading: string; submission: string; operator: string; receivedMs: number; atMs: number }>(`
    SELECT reading, submission, actor AS operator, recorded_ms::double precision AS "receivedMs",
      at_ms::double precision AS "atMs" FROM checklist_entry WHERE site = $1 AND book = $2 AND reading = ANY($3::text[])`,
  [user.site, book.id, wanted]);
  for (const { reading, ...row } of rows) found.set(reading, row);
  return found;
}

type Sources = Awaited<ReturnType<typeof sources>>;

function point(found: Sources, value: Point | null | undefined) {
  if (!value) return null;
  const source = found.get(value.id);
  return { day: value.day, atMs: value.ms, value: hours(value.milli), reading: value.id,
    submission: source?.submission ?? null, operator: source?.operator ?? null };
}

const points = (rows: Row[]) => rows.flatMap(row => [row.start?.id, row.end?.id]);

function period(found: Sources, row: Row) {
  return { day: row.day, hours: row.hours, reason: row.reason, over25: row.over25,
    start: point(found, row.start), end: point(found, row.end) };
}

const nextDay = (day: string) => new Date(Date.parse(day + 'T00:00:00Z') + 86_400_000).toISOString().slice(0, 10);

// What one book says of a range of days: the periods page shows it, and the report (X03) adds nothing of its own.
export function periodFigures(saved: Saved | null, model: Model, session: Session, range: Range) {
  // The first daily point of a book is where counting begins, not a period with unknown hours.
  const first = saved?.state.current[0];
  const baseline = first && !first.start && first.reason === 'MISSING_START' &&
    first.day >= range.from && first.day <= range.through ? first.day : null;
  // A view copies the whole calculation, tens of milliseconds for a year of readings: only one is made here (X06).
  const counted = model.view(session, baseline ? { from: nextDay(baseline), through: range.through } : range);
  // The periods of the whole range, the first point included: what a view of the range would list.
  const rows = saved?.state.current.filter(row => row.day >= range.from && row.day <= range.through) ?? [];
  const pending = counted.proposals.filter(proposal => proposal.state === 'PENDING');

  const reasons = new Set<string>();
  if (counted.verifiedTotal === null) {
    for (const row of counted.rows) if (row.hours === null) reasons.add(row.reason ?? 'CONFLICT');
    if (pending.length) reasons.add('PROPOSAL');
    // Rows with figures that still cannot be added: a closed period and its neighbour use different readings.
    if (!reasons.size) reasons.add(counted.rows.length ? 'BOUNDARY' : baseline ? 'MISSING_START' : 'NO_DATA');
  }
  const confirmed = (saved?.meterDecisions ?? []).map(decision => {
    const [, , fromDay] = JSON.parse(decision.issue) as string[];
    const anchor = saved!.conflicts.readings.find(reading => reading.id === decision.anchor);
    const day = anchor ? vietnamDate(Date.parse(anchor.at)) : fromDay;
    return { day, fromDay, elapsed: decision.elapsed, current: decision.current, reason: decision.reason,
      actor: decision.actor, recordedMs: decision.recorded };
  }).filter(item => item.day >= range.from && item.fromDay <= range.through);
  return { rows, counted, baseline, reasons: [...reasons], confirmed };
}

export async function periodsView(db: PoolClient, user: User, equipment: string, params: URLSearchParams) {
  queryOf(params, ['from', 'through', 'book']);
  const range = dayRange(params);
  const { view, book, saved, model, writable } = await openBook(db, user, equipment, params);
  const session = manager(user);
  const { counted, baseline, reasons, confirmed } = periodFigures(saved, model, session, range);
  // The page also shows the row of the first point and the proposals of every day asked for.
  const all = baseline ? model.view(session, range) : counted;

  const proposals = all.proposals.filter(proposal => proposal.state !== 'SUPERSEDED');
  const found = await sources(db, user, book, [...points(all.rows),
    ...proposals.flatMap(proposal => points([proposal.old, ...proposal.proposed]))]);
  await ensureSessionCurrent(db, user);
  const actors = [...all.rows.map(row => row.closedBy), ...confirmed.map(item => item.actor),
    ...[...found.values()].map(item => item.operator)];
  return { ...view, ...range, baseline,
    rows: all.rows.map((row: Version) => ({ ...period(found, row), revision: row.revision, state: row.state,
      ...(row.state === 'CLOSED' && { closedBy: row.closedBy, closedMs: row.closedAt }),
      canLock: writable && row.state === 'OPEN' && row.hours !== null })),
    total: counted.verifiedTotal, needsReconciliation: counted.needsReconciliation, reasons,
    proposals: proposals.map(proposal => ({ id: proposal.id, revision: proposal.revision, day: proposal.day,
      state: proposal.state, delta: proposal.delta, canApprove: writable && proposal.state === 'PENDING' && !proposal.blocked,
      canReject: writable && proposal.state === 'PENDING',
      old: period(found, proposal.old), proposed: proposal.proposed.map(row => period(found, row)) })),
    confirmed,
    ...await memberNames(db, user.site, actors) };
}

export async function issuesView(db: PoolClient, user: User, equipment: string, params: URLSearchParams) {
  queryOf(params, ['book']);
  const { view, book, saved, model, writable } = await openBook(db, user, equipment, params);
  const summary = model.summary();
  const conflicts = saved?.conflicts;
  const readings = new Map((conflicts?.readings ?? []).map(reading => [reading.id, reading]));
  const settled = new Set(conflicts?.confirmedAtAnchor ?? []);
  const anchor = conflicts?.anchor;
  const marks = [...readings.values()].filter(reading => reading.replaced && !settled.has(reading.id) &&
    (!anchor || Date.parse(reading.at) >= anchor.ms));
  const groups = (conflicts?.groups ?? []).map(([ms, group]) => ({ ms, ...group }))
    .sort((left, right) => Number(left.issue.state === 'RESOLVED') - Number(right.issue.state === 'RESOLVED') || right.ms - left.ms);
  const proposals = (saved?.state.proposals ?? []).filter(proposal => proposal.state === 'PENDING');
  const historical = saved?.historicalReadings ?? [];
  const found = await sources(db, user, book, [...groups.flatMap(group => group.issue.candidates.map(item => item.id)),
    ...marks.map(item => item.id), ...historical.map(item => item.id), summary.last?.id, summary.since?.id,
    ...proposals.flatMap(proposal => points([proposal.old, ...proposal.proposed]))]);
  const { rows: history } = !book ? { rows: [] } : await db.query<{ seq: number; kind: string; actor: string;
    atMs: number; data: object }>(`SELECT seq, kind, actor, recorded_ms::double precision AS "atMs", data
    FROM checklist_entry WHERE site = $1 AND book = $2 AND kind <> 'SUBMISSION' ORDER BY seq DESC LIMIT 100`,
  [user.site, book.id]);

  const reading = (item: { id: string; at: string; value: string; replaced?: boolean }) => {
    const source = found.get(item.id);
    return { reading: item.id, atMs: Date.parse(item.at), value: item.value, marked: item.replaced === true,
      submission: source?.submission ?? null, operator: source?.operator ?? null, receivedMs: source?.receivedMs ?? null };
  };
  const { meterIssue } = summary;
  const openGroups = groups.filter(group => group.issue.state === 'OPEN').length;
  await ensureSessionCurrent(db, user);
  return { ...view,
    review: writable && summary.review,
    counts: { conflicts: summary.conflicts, meter: summary.meter, marks: summary.marks, proposals: summary.proposals },
    groups: groups.map(group => ({ id: group.issue.id, revision: group.issue.revision, state: group.issue.state,
      atMs: group.ms, day: group.issue.day,
      selected: group.issue.state === 'RESOLVED' ? group.resolution?.select ?? null : null,
      candidates: group.issue.candidates.map(candidate => reading(readings.get(candidate.id)!)) })),
    meter: meterIssue && { issue: meterIssue.id, revision: meterIssue.revision, reason: meterIssue.reason,
      day: (JSON.parse(meterIssue.id) as string[])[2], canConfirm: writable && !openGroups && !!summary.last,
      since: point(found, summary.since), anchor: point(found, summary.last) },
    marks: marks.map(reading),
    // A mark with no daily point after it yet cannot be confirmed, only taken back.
    waitingAnchor: marks.length > 0 && !meterIssue && !openGroups,
    // Up to this instant the newest meter confirmation settled the hours for good.
    confirmedMs: anchor?.ms ?? null,
    proposals: proposals.map(proposal => ({ id: proposal.id, revision: proposal.revision, day: proposal.day,
      delta: proposal.delta, canApprove: writable && !proposal.blocked, canReject: writable,
      old: period(found, proposal.old), proposed: proposal.proposed.map(row => period(found, row)) })),
    historical: historical.map(reading),
    history,
    ...await memberNames(db, user.site, [...history.map(item => item.actor), ...[...found.values()].map(item => item.operator)]) };
}
