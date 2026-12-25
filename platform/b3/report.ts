// B8, X01 to X06: basic reports for a manager. One statement reads everything at one moment; the figures are then
// calculated without a transaction, one vehicle's book at a time. The rules of the figures are those of the pages
// that already show them: nothing here states one a second time.
import type { PoolClient } from 'pg';
import { dayRange, queryOf } from './checklist';
import { manager, periodFigures } from './checklist-book';
import { hours, openModel, savedState } from './checklist-model';
import type { Row } from './checklist-model';
import { cycleColumns, presentBook, vietnamDate } from './cycle';
import { identifier, requireInput } from './http';
import type { User } from './http';
import { SOON, standing } from './overview';
import type { Schedule } from './overview';
import type { Report, ReportDone, ReportHoursRow, ReportRepairRow, ReportTicket, ReportVehicle } from './report-answer';
import { now, pool, reportLimitMs } from './runtime';
import { openTime } from './spans';

const DAY_MS = 86_400_000;
export const REPORT_LIMITS = { days: 366, tickets: 10_000 };

type Installed = { catalog: boolean; cycle: boolean; checklist: boolean };
export type Asked = { from: string; through: string; equipment: string | null; starts: number; ends: number; atMs: number };
type Book = { id: string; equipment: string; stayMs: number; current: boolean; state: Buffer | null };
type Found = { vehicles: ReportVehicle[]; tickets: Omit<ReportTicket, 'review'>[]; books: Book[];
  schedules: (Schedule & { equipment: string })[]; done: ReportDone[]; people: { member: string; name: string }[] };

// X01. Days are Vietnam days, both ends included, the present month when none are asked for.
export function parseReport(params: URLSearchParams): Asked {
  queryOf(params, ['from', 'through', 'equipment']);
  const atMs = now();
  const { from, through } = dayRange(params);
  requireInput(from <= vietnamDate(atMs));
  const days = (Date.parse(through + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / DAY_MS + 1;
  requireInput(days <= REPORT_LIMITS.days, 422, 'REPORT_DAYS');
  const equipment = params.get('equipment');
  requireInput(equipment === null || identifier(equipment), 404, 'NOT_FOUND');
  const starts = Date.parse(from + 'T00:00:00+07:00');
  return { from, through, equipment, starts, ends: Date.parse(through + 'T00:00:00+07:00') + DAY_MS, atMs };
}

export async function reportVehicles(db: PoolClient, site: string, catalog: boolean) {
  const { rows } = await db.query<ReportVehicle>(`SELECT e.id, e.code, e.lifecycle,
    ${catalog ? 'c.name' : 'NULL::text AS name'} FROM equipment e
    ${catalog ? 'LEFT JOIN catalog_equipment c ON (c.site, c.equipment) = (e.site, e.id)' : ''}
    WHERE e.site = $1 ORDER BY e.code, e.id`, [site]);
  return rows;
}

// Everything the report is made of, in one statement: at READ COMMITTED, separate ones would see different moments.
export async function readReport(db: PoolClient, user: User, asked: Asked, installed: Installed): Promise<Found> {
  const part = (name: string, data: string, from: string, order: string, state = 'NULL::bytea') =>
    `SELECT '${name}' AS part, ${data} AS data, ${state} AS state, ${order} FROM asked a, ${from}`;
  const parts = [
    part('vehicles', `jsonb_build_object('id', e.id, 'code', e.code, 'lifecycle', e.lifecycle,
        'name', ${installed.catalog ? 'c.name' : 'NULL'})`,
    `equipment e ${installed.catalog ? 'LEFT JOIN catalog_equipment c ON (c.site, c.equipment) = (e.site, e.id)' : ''}
      WHERE e.site = a.site`, 'e.code AS code, e.id AS id, 0::bigint AS at'),
    // X02. Open during some of the range, or with times that cannot be right. One more than the limit tells.
    part('tickets', `jsonb_build_object('id', t.id, 'equipment', t.equipment, 'code', t.code, 'description', t.description,
        'state', t.state, 'openedMs', t.opened_ms, 'closedMs', t.closed_ms, 'assignee', t.assignee, 'work', t.work)`,
    `LATERAL (SELECT r.*, e.code FROM repair r JOIN equipment e ON (e.site, e.id) = (r.site, r.equipment)
      WHERE r.site = a.site AND (a.equipment IS NULL OR r.equipment = a.equipment)
        AND ((r.opened_ms < a.ends AND (r.closed_ms IS NULL OR r.closed_ms >= a.starts))
          OR (r.state = 'CLOSED' AND (r.closed_ms IS NULL OR r.closed_ms < r.opened_ms)))
      LIMIT ${REPORT_LIMITS.tickets + 1}) t`, 't.code, t.equipment, t.opened_ms'),
    part('people', `jsonb_build_object('member', p.member_id, 'name', to_jsonb(p)->>'display_name')`,
      `employee p WHERE p.site = a.site AND to_jsonb(p)->>'display_name' <> ''`, 'NULL, p.member_id, 0'),
    ...(installed.checklist ? [part('books', `jsonb_build_object('id', b.id, 'equipment', b.equipment,
        'stayMs', b.stay_ms, 'current', e.lifecycle = 'ACTIVE' AND ${presentBook})`,
    `checklist_book b JOIN equipment e ON (e.site, e.id) = (b.site, b.equipment)
      WHERE b.site = a.site AND (a.equipment IS NULL OR b.equipment = a.equipment)`,
    'e.code, e.id, b.stay_ms', 'b.state')] : []),
    ...(installed.cycle ? [
      part('schedules', 'to_jsonb(s)', `LATERAL (SELECT ${cycleColumns}, e.code FROM maintenance_cycle c
        JOIN equipment e ON (e.site, e.id) = (c.site, c.equipment)
        WHERE c.site = a.site AND e.lifecycle = 'ACTIVE' AND (a.equipment IS NULL OR c.equipment = a.equipment)) s`,
      's.code, s.system, 0'),
      // X04. Only the closing of a linked ticket is work done: a schedule being set up or moved carries old dates.
      part('done', `jsonb_build_object('equipment', c.equipment, 'code', e.code, 'system', h.data->'after'->>'system',
          'kind', h.data->'after'->>'kind', 'job', h.data->'after'->>'job', 'date', h.data->'after'->>'completed',
          'work', h.reason, 'actor', h.actor, 'atMs', h.at_ms)`,
      `maintenance_cycle_event h JOIN maintenance_cycle c ON (c.site, c.id) = (h.site, h.cycle_id)
        JOIN equipment e ON (e.site, e.id) = (c.site, c.equipment)
        WHERE h.site = a.site AND h.action = 'COMPLETE' AND (a.equipment IS NULL OR c.equipment = a.equipment)
          AND h.data->'after'->>'completed' BETWEEN a.first AND a.last`, 'e.code, c.id, h.at_ms'),
    ] : []),
  ];
  const { rows } = await db.query<{ part: keyof Found; data: never; state: Buffer | null }>(`
    WITH asked AS NOT MATERIALIZED (SELECT $1::text AS site, $2::text AS equipment, $3::bigint AS starts,
      $4::bigint AS ends, $5::text AS first, $6::text AS last)
    SELECT part, data, state FROM (${parts.join('\n UNION ALL ')}) found ORDER BY part, code, id, at, data->>'kind', data->>'id'`,
  [user.site, asked.equipment, asked.starts, asked.ends, asked.from, asked.through]);

  const found: Found = { vehicles: [], tickets: [], books: [], schedules: [], done: [], people: [] };
  for (const row of rows) {
    if (row.part === 'books') found.books.push({ ...(row.data as Omit<Book, 'state'>), state: row.state });
    else (found[row.part] as unknown[]).push(row.data);
  }
  // A vehicle of another site is not there for this manager.
  requireInput(asked.equipment === null || found.vehicles.some(item => item.id === asked.equipment), 404, 'NOT_FOUND');
  return found;
}

function grouped<T extends { equipment: string }>(rows: T[]) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(row.equipment);
    if (group) group.push(row);
    else groups.set(row.equipment, [row]);
  }
  return groups;
}

// X02. The four numbers of the tickets given, which are also the ones listed.
function counted(tickets: ReportTicket[], { starts, ends }: Asked) {
  const good = tickets.filter(ticket => !ticket.review);
  const closedMs = (ticket: ReportTicket) => ticket.closedMs ?? Infinity;
  return {
    carried: good.filter(ticket => ticket.openedMs < starts && closedMs(ticket) >= starts).length,
    opened: good.filter(ticket => ticket.openedMs >= starts && ticket.openedMs < ends).length,
    closed: good.filter(ticket => closedMs(ticket) >= starts && closedMs(ticket) < ends).length,
    open: good.filter(ticket => ticket.openedMs < ends && closedMs(ticket) >= ends).length,
    pending: good.filter(ticket => ticket.state !== 'CLOSED').length,
    review: tickets.length - good.length,
  };
}

function repairs(found: Found, asked: Asked): Report['repairs'] {
  const tickets = found.tickets.map(ticket => ({ ...ticket,
    review: ticket.state === 'CLOSED' && (ticket.closedMs === null || ticket.closedMs < ticket.openedMs) }));
  const byVehicle = grouped(tickets);
  const totals = { carried: 0, opened: 0, closed: 0, open: 0, pending: 0, review: 0 };
  const rows: ReportRepairRow[] = [];
  let idle = 0;
  for (const { id, code, lifecycle } of found.vehicles) {
    const own = byVehicle.get(id) ?? [];
    if (asked.equipment === null && !own.length) {
      if (lifecycle === 'ACTIVE') idle += 1;
      continue;
    }
    if (asked.equipment !== null && asked.equipment !== id) continue;
    const figures = counted(own, asked);
    for (const name of Object.keys(totals) as (keyof typeof totals)[]) totals[name] += figures[name];
    // Only open tickets: nothing was measured, which is not the same as no time.
    const timeReason = figures.review ? 'REVIEW' as const
      : own.length && figures.pending === own.length ? 'PENDING' as const : null;
    const timeMs = timeReason ? null : openTime(own, asked.starts, asked.ends);
    rows.push({ equipment: id, code, lifecycle, ...figures, timeMs, timeReason });
  }
  return { rows, totals, idle, tickets };
}

// X03. One stay of one vehicle, or nothing when its book holds nothing in the range.
function stay(user: User, asked: Asked, vehicle: ReportVehicle, book: Book): ReportHoursRow | null {
  const saved = savedState(book);
  const model = openModel(user.site, book.equipment, saved);
  const figures = periodFigures(saved, model, manager(user), { from: asked.from, through: asked.through });
  if (!figures.rows.length && !figures.confirmed.length) return null;
  const { rows, verifiedTotal } = figures.counted;
  const point = (value: Row['start'] | undefined) =>
    value ? { day: value.day, atMs: value.ms, value: hours(value.milli) } : null;
  return { equipment: vehicle.id, code: vehicle.code, lifecycle: vehicle.lifecycle, book: book.id, stayMs: book.stayMs,
    current: book.current, total: verifiedTotal, periods: rows.length,
    closed: rows.filter(row => row.state === 'CLOSED').length,
    first: point(rows[0]?.start), last: point(rows.filter(row => row.end).at(-1)?.end), reasons: figures.reasons,
    held: figures.rows.filter(row => row.hours === null).map(({ day, reason }) => ({ day, reason, hours: null })),
    confirmed: figures.confirmed };
}

// Between two books the server is left to others (X06). The report holds no database connection while it
// calculates, so a connection in use is another request at work: it is waited for, up to a bound. With one turn
// only, somebody writing meanwhile would move one step for each vehicle.
const SHARE_MS = 30;
async function breathe() {
  const until = performance.now() + SHARE_MS;
  do await new Promise(setImmediate); while (pool.totalCount > pool.idleCount && performance.now() < until);
}

// One book at a time for all reports together, each with the pause after it. Reports that ran side by side would
// each put a book between two steps of somebody writing. They take turns book by book, so one vehicle is not
// kept behind a report of the whole site.
let turn = Promise.resolve();
async function inTurn<T>(work: () => T) {
  const before = turn;
  let done = () => {};
  turn = new Promise(resolve => { done = resolve; });
  await before;
  try {
    const result = work();
    await breathe();
    return result;
  } finally {
    done();
  }
}

// Letting other requests in after each book: the server is one process and keeps serving.
// gone: the page that asked was closed, so nobody waits for the rest.
async function stays(user: User, asked: Asked, found: Found, gone: () => boolean) {
  const vehicles = new Map(found.vehicles.map(vehicle => [vehicle.id, vehicle]));
  const byVehicle = grouped(found.books);
  const started = performance.now();
  const rows: ReportHoursRow[] = [];
  for (const { id, code, lifecycle } of found.vehicles) {
    if (asked.equipment !== null && asked.equipment !== id) continue;
    const before = rows.length;
    for (const book of byVehicle.get(id) ?? []) {
      const row = await inTurn(() => stay(user, asked, vehicles.get(id)!, book));
      if (row) rows.push(row);
      requireInput(!gone(), 408, 'CLOSED');
      requireInput(performance.now() - started <= reportLimitMs, 422, 'REPORT_TIME');
    }
    // No figures is said as such, never as 0 hours. A vehicle that left is only listed when asked for by name.
    if (rows.length === before && (lifecycle === 'ACTIVE' || asked.equipment === id)) {
      rows.push({ equipment: id, code, lifecycle, book: null, stayMs: null, current: false, total: null, periods: 0,
        closed: 0, first: null, last: null, reasons: [], held: [], confirmed: [] });
    }
  }
  return rows;
}

export async function buildReport(user: User, asked: Asked, found: Found, installed: Installed,
  gone: () => boolean): Promise<Report> {
  requireInput(found.tickets.length <= REPORT_LIMITS.tickets, 422, 'REPORT_TICKETS');
  const today = vietnamDate(asked.atMs);
  const listed = repairs(found, asked);
  const stayRows = installed.checklist ? await stays(user, asked, found, gone) : undefined;
  const schedules = installed.cycle ? found.schedules.map(schedule => {
    const { row, due, soon, confirm } = standing(schedule, today);
    return { ...row, equipment: schedule.equipment, due, soon, confirm };
  }) : [];
  const done = [...found.done].sort((left, right) => left.date < right.date ? -1 : left.date > right.date ? 1 : 0);

  const names = new Map(found.people.map(person => [person.member, person.name]));
  const mentioned = [user.member, ...listed.tickets.map(ticket => ticket.assignee), ...done.map(item => item.actor),
    ...(stayRows ?? []).flatMap(row => row.confirmed.map(item => item.actor))];
  const used = Object.fromEntries(mentioned.filter((member): member is string => !!member && names.has(member))
    .map(member => [member, names.get(member)!]));
  return { site: user.site, member: user.member, atMs: asked.atMs, today, from: asked.from, through: asked.through,
    partial: asked.ends > asked.atMs, equipment: asked.equipment, vehicles: found.vehicles,
    ...(Object.keys(used).length > 0 && { names: used }), repairs: listed,
    ...(stayRows && { hours: { rows: stayRows } }),
    ...(installed.cycle && { maintenance: { thresholds: SOON, schedules, done } }) };
}
