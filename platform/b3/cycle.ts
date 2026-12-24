import type { PoolClient } from 'pg';
import { hash, id, identifier, note, requireInput } from './http';
import type { Result, User } from './http';
import { ensureSessionCurrent } from './identity';
import { nextService } from './maintenance-rules';
import { memberNames } from './names';
import { now } from './runtime';

type Kind = 'SERVICE' | 'OVERHAUL';
type Interval = { months: number | null; hours: number | null };
type Reading = { currentMeter: number | null };
type Existing = { id: string; revision: number; reason: string };
type Create = Interval & Reading & {
  action: 'CREATE'; equipment: string; system: string; kind: Kind; job: string;
  completed: string; completedMeter: number | null; reason: string;
};
type Change = Existing & (
  | (Interval & { action: 'ADJUST' })
  | (Reading & { action: 'READ'; changed: boolean })
  | { action: 'CONFIRM'; currentMeter: number; elapsed: number }
  | { action: 'LINK'; repairId: string }
);
type CycleRequest = Create | Change;
type Cycle = Omit<Create, 'action' | 'reason'> & {
  id: string; revision: number; repairId: string | null; meterReview: boolean;
  confirmedMeter: number | null; confirmedElapsed: number | null;
};
type History = { revision: number; action: CycleRequest['action'] | 'COMPLETE' | 'TRANSFER_IN' | 'METER_CHANGE'; actor: string;
  atMs: number; reason: string; data: object };

const RETRY_WINDOW_MS = 86_400_000;
const siteDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric', month: '2-digit', day: '2-digit' });

export function vietnamDate(ms: number) {
  const parts = Object.fromEntries(siteDay.formatToParts(ms).map(part => [part.type, part.value]));
  return `${parts.year.padStart(4, '0')}-${parts.month}-${parts.day}`;
}

function meter(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= 1_000_000_000 && Math.round(value * 100) / 100 === value;
}

function shortText(value: string) {
  return value.length > 0 && [...value].length <= 60 && !value.includes('\0');
}

export function cycleInterval({ months, hours }: Record<string, unknown>): Interval {
  requireInput(months === null || (typeof months === 'number' && Number.isInteger(months) && months >= 1 && months <= 1200));
  requireInput(hours === null || (meter(hours) && hours > 0));
  requireInput(months !== null || hours !== null);
  return { months, hours };
}

export function cycleLabels(rawSystem: unknown, rawJob: unknown, kind: unknown): {system:string; job:string; kind:Kind} {
  requireInput(typeof rawSystem === 'string' && typeof rawJob === 'string' && (kind === 'SERVICE' || kind === 'OVERHAUL'));
  const system = rawSystem.normalize('NFKC').replace(/\s+/gu, ' ').trim().toUpperCase();
  const job = rawJob.trim();
  requireInput(shortText(system) && shortText(job));
  return { system, job, kind };
}

export function parseCycleRequest(data: Record<string, unknown>): CycleRequest {
  const { action, reason: rawReason } = data;
  requireInput(typeof rawReason === 'string');
  const reason = rawReason.trim();
  requireInput(note(reason));
  const count = Object.keys(data).length;
  if (action === 'CREATE') {
    const { equipment, system: rawSystem, kind, job: rawJob, completed, completedMeter, currentMeter } = data;
    requireInput(count === 11 && identifier(equipment) && typeof completed === 'string');
    const labels = cycleLabels(rawSystem, rawJob, kind);
    const ms = Date.parse(completed + 'T00:00:00Z');
    requireInput(/^\d{4}-\d{2}-\d{2}$/.test(completed) && !completed.startsWith('0000') &&
      Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === completed);
    requireInput((completedMeter === null || meter(completedMeter)) && (currentMeter === null || meter(currentMeter)));
    // Preserve the pre-batch CREATE property order for stored retry fingerprints.
    return { action, equipment, system: labels.system, kind: labels.kind, job: labels.job,
      completed, completedMeter, currentMeter, reason, ...cycleInterval(data) };
  }
  const { id, revision } = data;
  requireInput(identifier(id) && typeof revision === 'number' && Number.isSafeInteger(revision) && revision >= 1);
  const base = { id, revision, reason };
  switch (action) {
    case 'ADJUST':
      requireInput(count === 6);
      return { action, ...base, ...cycleInterval(data) };
    case 'READ': {
      const { currentMeter, changed } = data;
      requireInput(count === 6 && typeof changed === 'boolean' && (currentMeter === null || meter(currentMeter)));
      return { action, ...base, currentMeter, changed };
    }
    case 'CONFIRM': {
      const { currentMeter, elapsed } = data;
      requireInput(count === 6 && meter(currentMeter) && meter(elapsed));
      return { action, ...base, currentMeter, elapsed };
    }
    case 'LINK':
      requireInput(count === 5 && identifier(data.repairId));
      return { action, ...base, repairId: data.repairId };
    default:
      requireInput(false);
  }
}

export function getDue(cycle: Omit<Cycle, 'id'>, today: string) {
  const { months, hours, completed, completedMeter, currentMeter, meterReview, confirmedElapsed, confirmedMeter } = cycle;
  const base = { today, completed, months: months ?? undefined, currentMeter };
  if (hours !== null && !meterReview && confirmedElapsed !== null && confirmedMeter !== null) {
    // Work in hundredths to avoid binary cancellation before nextService adds the remainder.
    const remaining = (Math.round(hours * 100) - Math.round(confirmedElapsed * 100)) / 100;
    if (remaining <= 0) {
      const dates = nextService({ ...base, hours, meterChanged: true });
      return { ...dates, meter: confirmedMeter, byHours: true, confirmHours: false, status: 'DUE' };
    }
    return nextService({ ...base, hours: remaining, completedMeter: confirmedMeter });
  }
  return nextService({ ...base, hours: hours ?? undefined, completedMeter, meterChanged: meterReview });
}

export const cycleColumns = `c.id, c.equipment, c.system, c.kind, c.job, c.months, c.hours::float8,
  c.completed::text, c.completed_meter::float8 AS "completedMeter", c.current_meter::float8 AS "currentMeter",
  c.confirmed_meter::float8 AS "confirmedMeter", c.confirmed_elapsed::float8 AS "confirmedElapsed",
  c.meter_review AS "meterReview", c.revision, c.repair_id AS "repairId"`;

// W06. The same rule as currentStay in checklist-model.ts, for statements that read many books at once: a book
// `b` is the present one of vehicle `e` when it belongs to the stay now open, or to the only stay it ever had.
export const presentBook = `b.stay_ms = COALESCE((SELECT CASE WHEN l.ends_ms IS NULL THEN l.starts_ms ELSE -1 END
  FROM life_period l WHERE l.site = e.site AND l.equipment = e.id ORDER BY l.starts_ms DESC LIMIT 1), 0)`;

export async function cycleOverview(db: PoolClient, user: User, carryInstalled: boolean, checklistInstalled = false) {
  const today = vietnamDate(now());
  const { rows: [view] } = await db.query<{
    assets: { id: string; code: string }[];
    repairs: { id: string; equipment: string; description: string }[];
    items: (Cycle & { history: History[]; lifecycle?: string; code?: string })[];
    checklist?: Record<string, { day: string; value: string }>;
  }>(`WITH cycles AS (
    SELECT ${cycleColumns}, ${carryInstalled ? `(SELECT jsonb_build_object('lifecycle', e.lifecycle, 'code', e.code)
      FROM equipment e WHERE (e.site, e.id) = (c.site, c.equipment)) AS vehicle,` : ''} COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'revision', h.revision, 'action', h.action, 'actor', h.actor, 'atMs', h.at_ms, 'reason', h.reason, 'data', h.data
    ) ORDER BY h.revision) FROM maintenance_cycle_event h WHERE (h.site, h.cycle_id) = (c.site, c.id)), '[]'::jsonb) AS history
    FROM maintenance_cycle c WHERE c.site = $1
  ) SELECT
    COALESCE((SELECT jsonb_agg(jsonb_build_object('id', e.id, 'code', e.code) ORDER BY e.code, e.id)
      FROM equipment e WHERE e.site = $1 AND e.lifecycle = 'ACTIVE'), '[]'::jsonb) AS assets,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('id', r.id, 'equipment', r.equipment, 'description', r.description)
      ORDER BY r.opened_ms DESC, r.id) FROM repair r
      JOIN equipment e ON (e.site, e.id) = (r.site, r.equipment)
      JOIN repair_plan p ON (p.site, p.repair_id) = (r.site, r.id)
      WHERE r.site = $1 AND r.state = 'ASSIGNED' AND p.kind = 'PLANNED' AND e.lifecycle = 'ACTIVE'
        AND NOT EXISTS (SELECT 1 FROM maintenance_cycle_link l WHERE (l.site, l.repair_id) = (r.site, r.id))
    ), '[]'::jsonb) AS repairs,
    COALESCE((SELECT jsonb_agg(to_jsonb(c) ${carryInstalled ? "- 'vehicle' || c.vehicle" : ''}
      ORDER BY c.equipment, c.system, c.kind, c.id) FROM cycles c), '[]'::jsonb) AS items
    ${checklistInstalled ? `, (SELECT jsonb_object_agg(b.equipment, jsonb_build_object('day', b.latest_day,
      'value', b.latest_value)) FROM checklist_book b JOIN equipment e ON (e.site, e.id) = (b.site, b.equipment)
      WHERE b.site = $1 AND e.lifecycle = 'ACTIVE' AND ${presentBook} AND NOT b.review AND b.latest_value IS NOT NULL
    ) AS checklist` : ''}`,
  [user.site]);

  const items = view.items.map(cycle => {
    const { completedMeter, meterReview, confirmedMeter, confirmedElapsed, ...item } = cycle;
    // A vehicle that left or was retired keeps its history here but is never due.
    const active = item.lifecycle === undefined || item.lifecycle === 'ACTIVE';
    return { ...item, ...(carryInstalled && { active }), due: active ? getDue(cycle, today) : null };
  });
  // W05. The figure the checklist book offers for each vehicle that waits for no decision. It is only shown:
  // the schedule keeps the meter a manager confirmed.
  const checklist = Object.fromEntries(Object.entries(view.checklist ?? {})
    // A meter in the schedules has two decimals: the third is cut, never rounded up.
    .map(([equipment, { day, value }]) => [equipment, { day, meter: Number(value.slice(0, -1)) }] as const)
    .filter(([, { meter: figure }]) => figure <= 1_000_000_000));
  delete view.checklist;
  return { today, ...view, items, ...(Object.keys(checklist).length > 0 && { checklist }), ...await memberNames(db, user.site,
    view.items.flatMap(cycle => cycle.history.map(event => event.actor))) };
}

async function record(db: PoolClient, user: User, cycle: Cycle, action: History['action'], timestamp: number,
  reason: string, data: object) {
  await db.query(`INSERT INTO maintenance_cycle_event (site, cycle_id, revision, action, actor, at_ms, reason, data)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`, [user.site, cycle.id, cycle.revision, action, user.member, timestamp, reason, data]);
}

async function update(db: PoolClient, site: string, cycle: Cycle) {
  await db.query(`UPDATE maintenance_cycle SET months = $3, hours = $4, completed = $5, completed_meter = $6,
    current_meter = $7, confirmed_meter = $8, confirmed_elapsed = $9, meter_review = $10, revision = $11, repair_id = $12
    WHERE site = $1 AND id = $2`, [site, cycle.id, cycle.months, cycle.hours, cycle.completed, cycle.completedMeter,
    cycle.currentMeter, cycle.confirmedMeter, cycle.confirmedElapsed, cycle.meterReview, cycle.revision, cycle.repairId]);
}

function newCycle(request: Create, today: string): Omit<Cycle, 'id'> {
  requireInput(request.completed <= today, 400, 'INVALID');
  const { action, reason, ...fields } = request;
  return { ...fields, revision: 1, repairId: null, confirmedMeter: null, confirmedElapsed: null,
    meterReview: request.completedMeter === null || request.currentMeter === null || request.currentMeter < request.completedMeter };
}

export function previewCycleDue(request: Create, today: string) {
  return getDue(newCycle(request, today), today);
}

async function createCycle(db: PoolClient, user: User, request: Create, today: string): Promise<Cycle> {
  const cycle = { ...newCycle(request, today), id: id() };
  const result = await db.query(`INSERT INTO maintenance_cycle (site, id, equipment, system, kind, job, months, hours,
    completed, completed_meter, current_meter, meter_review, revision) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,1)
    ON CONFLICT (site, equipment, system, kind) DO NOTHING`, [user.site, cycle.id, cycle.equipment, cycle.system, cycle.kind,
    cycle.job, cycle.months, cycle.hours, cycle.completed, cycle.completedMeter, cycle.currentMeter, cycle.meterReview]);
  requireInput(result.rowCount === 1, 409, 'DUPLICATE');
  return cycle;
}

export async function createBatchCycle(db: PoolClient, user: User, request: Create, timestamp: number,
  source: { templateId: string; revision: number; line: number }) {
  const cycle = await createCycle(db, user, request, vietnamDate(timestamp));
  const { action, reason, ...values } = request;
  await record(db, user, cycle, action, timestamp, reason, { values, before: null, after: cycle, source });
  return cycle.id;
}

function applyChange(cycle: Cycle, request: Change): Cycle {
  const updated = { ...cycle, revision: cycle.revision + 1 };
  switch (request.action) {
    case 'ADJUST':
      requireInput(cycle.repairId === null, 409, 'OPEN_REPAIR');
      return { ...updated, months: request.months, hours: request.hours };
    case 'READ':
      requireInput(cycle.hours !== null, 409, 'STATE');
      return { ...updated, currentMeter: request.currentMeter, meterReview: cycle.meterReview || request.changed ||
        request.currentMeter === null || (cycle.currentMeter !== null && request.currentMeter < cycle.currentMeter) };
    case 'CONFIRM':
      requireInput(cycle.hours !== null, 409, 'STATE');
      return { ...updated, currentMeter: request.currentMeter, confirmedMeter: request.currentMeter,
        confirmedElapsed: request.elapsed, meterReview: false };
    case 'LINK':
      requireInput(cycle.repairId === null, 409, 'OPEN_REPAIR');
      return { ...updated, repairId: request.repairId };
  }
}

export async function writeCycle(db: PoolClient, user: User, request: CycleRequest, key: string): Promise<Result> {
  // Lock order: repair (as closure does), then equipment (as transfer does), then the schedule.
  const repair = request.action === 'LINK' ? (await db.query<{ equipment: string; state: string }>(
    'SELECT equipment, state FROM repair WHERE site = $1 AND id = $2 FOR UPDATE', [user.site, request.repairId])).rows[0] : null;
  if (request.action === 'LINK') requireInput(repair, 404, 'NOT_FOUND');
  const equipment = request.action === 'CREATE' ? request.equipment : (await db.query<{ equipment: string }>(
    'SELECT equipment FROM maintenance_cycle WHERE site = $1 AND id = $2', [user.site, request.id])).rows[0]?.equipment;
  const lifecycle = (await db.query<{ lifecycle: string }>(
    'SELECT lifecycle FROM equipment WHERE site = $1 AND id = $2 FOR SHARE', [user.site, equipment])).rows[0]?.lifecycle;
  requireInput(lifecycle, 404, 'NOT_FOUND');
  const stored = request.action !== 'CREATE' ? (await db.query<Cycle>(
    `SELECT ${cycleColumns} FROM maintenance_cycle c WHERE c.site = $1 AND c.id = $2 FOR UPDATE`,
    [user.site, request.id])).rows[0] : null;
  const previous = stored && { ...stored, lifecycle };
  await ensureSessionCurrent(db, user);
  const timestamp = now();
  const fingerprint = hash(JSON.stringify(request));
  const { rows: [prior] } = await db.query<{ fingerprint: string; id: string; revision: number; retry_until_ms: string }>(`
    SELECT fingerprint, cycle_id AS id, revision, retry_until_ms FROM maintenance_cycle_request
    WHERE site = $1 AND actor = $2 AND request_key = $3`, [user.site, user.member, key]);
  if (prior) {
    requireInput(prior.fingerprint === fingerprint, 409, 'KEY_REUSED');
    requireInput(timestamp < Number(prior.retry_until_ms), 409, 'RETRY_EXPIRED');
    return { status: 200, body: { id: prior.id, revision: prior.revision } };
  }
  requireInput(lifecycle === 'ACTIVE', 404, 'NOT_FOUND');

  let cycle: Cycle;
  if (request.action === 'CREATE') {
    cycle = await createCycle(db, user, request, vietnamDate(timestamp));
  } else {
    requireInput(previous?.revision === request.revision, 409, 'STALE');
    cycle = applyChange(previous, request);
    if (request.action === 'LINK') {
      const { rows: [plan] } = await db.query<{ kind: string }>(
        'SELECT kind FROM repair_plan WHERE site = $1 AND repair_id = $2', [user.site, request.repairId]);
      requireInput(repair?.state === 'ASSIGNED' && repair.equipment === cycle.equipment && plan?.kind === 'PLANNED', 409, 'STATE');
      const link = await db.query(`INSERT INTO maintenance_cycle_link (site, repair_id, cycle_id) VALUES ($1,$2,$3)
        ON CONFLICT (site, repair_id) DO NOTHING`, [user.site, request.repairId, cycle.id]);
      requireInput(link.rowCount === 1, 409, 'DUPLICATE');
    }
    await update(db, user.site, cycle);
  }
  const { action, reason, ...values } = request;
  await record(db, user, cycle, action, timestamp, reason, { values, before: previous, after: cycle });
  await db.query(`INSERT INTO maintenance_cycle_request (site, actor, request_key, fingerprint, cycle_id, revision, retry_until_ms)
    VALUES ($1,$2,$3,$4,$5,$6,$7)`, [user.site, user.member, key, fingerprint, cycle.id, cycle.revision, timestamp + RETRY_WINDOW_MS]);
  return { status: 201, body: { id: cycle.id, revision: cycle.revision } };
}

// W05. A confirmed meter change sends every schedule counted in hours back to "confirm hours", in the
// transaction that confirms it. Month-only schedules and ones already waiting are left as they are, and so
// are the completion date, the interval, the stored meter and a linked ticket.
export async function meterChanged(db: PoolClient, user: User, equipment: string, timestamp: number, reason: string,
  cause: object) {
  const { rows } = await db.query<Cycle>(`SELECT ${cycleColumns} FROM maintenance_cycle c
    WHERE c.site = $1 AND c.equipment = $2 ORDER BY c.system, c.kind FOR UPDATE`, [user.site, equipment]);
  const changed = rows.filter(cycle => cycle.hours !== null && !cycle.meterReview);
  for (const before of changed) {
    const after = { ...before, meterReview: true, revision: before.revision + 1 };
    await update(db, user.site, after);
    await record(db, user, after, 'METER_CHANGE', timestamp, reason, { cause, before, after });
  }
  return changed.length;
}

type Source = { site: string; equipment: string };

// S07. Runs inside the transaction that moves the vehicle, after both equipment rows are locked.
// Only the work description, intervals and last completion date travel. Meter figures, history and
// ticket numbers stay at the site that recorded them.
export async function carryCycles(
  db: PoolClient, user: User, source: Source, equipment: string, timestamp: number, reason: string,
) {
  const read = async (site: string, id: string, lock: 'SHARE' | 'UPDATE') => (await db.query<Cycle>(
    `SELECT ${cycleColumns} FROM maintenance_cycle c WHERE c.site = $1 AND c.equipment = $2
      ORDER BY c.system, c.kind FOR ${lock}`, [site, id])).rows;
  const incoming = await read(source.site, source.equipment, 'SHARE');
  const kept = await read(user.site, equipment, 'UPDATE');
  const unread = { completedMeter: null, currentMeter: null, confirmedMeter: null, confirmedElapsed: null,
    meterReview: true, repairId: null };
  const save = async (before: Cycle | null, after: Cycle, origin: object) => {
    if (before) await update(db, user.site, after);
    else await db.query(`INSERT INTO maintenance_cycle (site, id, equipment, system, kind, job, months, hours,
      completed, meter_review, revision) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true,1)`,
    [user.site, after.id, equipment, after.system, after.kind, after.job, after.months, after.hours, after.completed]);
    await db.query('UPDATE maintenance_cycle SET job = $3, arrived_ms = $4 WHERE site = $1 AND id = $2',
      [user.site, after.id, after.job, timestamp]);
    await record(db, user, after, 'TRANSFER_IN', timestamp, reason, { source: origin, before, after });
  };
  for (const from of incoming) {
    const own = kept.find(x => x.system === from.system && x.kind === from.kind) ?? null;
    const after = { ...(own ?? { id: id(), equipment, system: from.system, kind: from.kind }),
      job: from.job, months: from.months, hours: from.hours, completed: from.completed, ...unread,
      revision: (own?.revision ?? 0) + 1 };
    await save(own, after, { site: source.site, cycle: from.id, revision: from.revision });
  }
  // A schedule kept from an earlier stay that did not come back: only its hours need confirming again.
  for (const own of kept) {
    if (incoming.some(x => x.system === own.system && x.kind === own.kind)) continue;
    await save(own, { ...own, ...unread, revision: own.revision + 1 }, { site: source.site });
  }
}

export async function completeLinkedCycle(db: PoolClient, user: User, repairId: string, timestamp: number, work: string) {
  const { rows: [cycle] } = await db.query<Cycle>(`
    SELECT ${cycleColumns} FROM maintenance_cycle c WHERE c.site = $1 AND c.repair_id = $2 FOR UPDATE`, [user.site, repairId]);
  if (!cycle) return;
  const updated = { ...cycle, revision: cycle.revision + 1, completed: vietnamDate(timestamp), repairId: null,
    completedMeter: null, currentMeter: null, confirmedMeter: null, confirmedElapsed: null, meterReview: true };
  await update(db, user.site, updated);
  await record(db, user, updated, 'COMPLETE', timestamp, work, { repairId, before: cycle, after: updated });
}

export async function requireUnlinkedCycle(db: PoolClient, site: string, repairId: string) {
  const linked = await db.query('SELECT 1 FROM maintenance_cycle WHERE site = $1 AND repair_id = $2', [site, repairId]);
  requireInput(linked.rowCount === 0, 409, 'OPEN_REPAIR');
}
