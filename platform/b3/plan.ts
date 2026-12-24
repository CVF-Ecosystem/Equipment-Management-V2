import type { PoolClient } from 'pg';
import { hash, id, identifier, note, requireInput } from './http';
import type { Result, User } from './http';
import { ensureSessionCurrent } from './identity';
import { resolveDeadline } from './maintenance-rules';
import { memberNames } from './names';
import { now } from './runtime';
import { requireUnlinkedCycle } from './cycle';

type Kind = 'PLANNED' | 'BREAKDOWN';
type PlanRequest =
  | { action: 'CREATE'; equipment: string; description: string; dueMs: number; reason: string }
  | { action: 'CONVERT'; id: string; revision: number; kind: Kind; dueMs: number | null; reason: string }
  | { action: 'EXTEND'; id: string; revision: number; dueMs: number; reason: string };
type History = {
  id: string; action: PlanRequest['action']; actor: string; atMs: number; reason: string;
  kind: Kind; previousMs: number | null; dueMs: number | null; revision: number; sequence: number | null;
  extensionId: string | null;
};
type PlanState = { id: string; kind: Kind; baseDueMs: number | null; revision: number; history: History[] };
type RepairPlanItem = PlanState & {
  equipment: string; code: string; description: string; state: string; version: number; assignee: string | null;
};

const RETRY_WINDOW_MS = 86_400_000;

function deadline(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 8_640_000_000_000_000;
}

export function parsePlanRequest(data: Record<string, unknown>): PlanRequest {
  const { action, reason, dueMs } = data;
  requireInput(note(reason));
  if (action === 'CREATE') {
    const { equipment, description } = data;
    requireInput(Object.keys(data).length === 5 && identifier(equipment) && note(description) && deadline(dueMs));
    return { action, equipment, description, dueMs, reason };
  }
  const { id, revision } = data;
  requireInput(identifier(id) && typeof revision === 'number' && Number.isSafeInteger(revision) && revision >= 0);
  if (action === 'CONVERT') {
    const { kind } = data;
    requireInput(Object.keys(data).length === 6 && (kind === 'PLANNED' || kind === 'BREAKDOWN') &&
      (dueMs === null || deadline(dueMs)));
    return { action, id, revision, kind, dueMs, reason };
  }
  requireInput(action === 'EXTEND' && Object.keys(data).length === 5 && deadline(dueMs));
  return { action, id, revision, dueMs, reason };
}

export function currentDeadline(plan: PlanState) {
  return resolveDeadline(plan.id, plan.baseDueMs, plan.history.filter(row => row.action === 'EXTEND').map(row => ({
    ticket: plan.id, id: row.extensionId, recorded: row.atMs, previous: row.previousMs,
    due: row.dueMs, sequence: row.sequence, reason: row.reason,
  })));
}

export const planColumns = `COALESCE(p.kind, 'BREAKDOWN') AS kind,
  p.base_due_ms AS "baseDueMs", COALESCE(p.revision, 0) AS revision,
  COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'id', h.id, 'action', h.action, 'actor', h.actor, 'atMs', h.at_ms, 'reason', h.reason,
    'kind', h.kind, 'previousMs', h.previous_ms, 'dueMs', h.due_ms, 'revision', h.revision,
    'sequence', h.sequence, 'extensionId', h.extension_id
  ) ORDER BY h.revision) FROM repair_plan_event h WHERE (h.site, h.repair_id) = (r.site, r.id)), '[]'::jsonb) AS history`;

export async function planOverview(db: PoolClient, user: User) {
  const { rows: [view] } = await db.query<{
    assets: { id: string; code: string }[]; items: RepairPlanItem[]; technicians: string[];
  }>(`WITH plan_items AS (
    SELECT r.id, r.equipment, e.code, r.description, r.state, r.version, r.assignee, r.opened_ms, ${planColumns}
    FROM repair r JOIN equipment e ON (e.site, e.id) = (r.site, r.equipment)
    LEFT JOIN repair_plan p ON (p.site, p.repair_id) = (r.site, r.id)
    WHERE r.site = $1
  ) SELECT
    COALESCE((SELECT jsonb_agg(jsonb_build_object('id', e.id, 'code', e.code) ORDER BY e.code, e.id)
      FROM equipment e WHERE e.site = $1 AND e.lifecycle = 'ACTIVE'), '[]'::jsonb) AS assets,
    COALESCE((SELECT jsonb_agg(to_jsonb(i) - 'opened_ms' ORDER BY i.opened_ms DESC, i.id)
      FROM plan_items i), '[]'::jsonb) AS items,
    COALESCE((SELECT array_agg(m.id ORDER BY m.id) FROM member m
      JOIN employee e ON (e.site, e.id) = (m.site, m.employee)
      JOIN account a ON (a.site, a.member) = (m.site, m.id)
      WHERE m.site = $1 AND m.role = 'TECH' AND m.active AND e.active), ARRAY[]::text[]) AS technicians`, [user.site]);

  const items = view.items.map(item => {
    const { deadline, review } = currentDeadline(item);
    const { baseDueMs, history, ...fields } = item;
    return { ...fields, dueMs: deadline, review, history: history.map(({ extensionId, ...event }) => event) };
  });
  return { ...view, items, ...await memberNames(db, user.site, [...view.technicians,
    ...view.items.flatMap(item => [item.assignee, ...item.history.map(event => event.actor)])]) };
}

export async function writePlan(
  db: PoolClient, user: User, request: PlanRequest, key: string,
  createRepair: (equipment: string, description: string, timestamp: number) => Promise<string>,
  cycleInstalled: boolean,
): Promise<Result> {
  const target = request.action === 'CREATE'
    ? await db.query<{ state: string }>('SELECT lifecycle AS state FROM equipment WHERE site = $1 AND id = $2 FOR SHARE',
        [user.site, request.equipment])
    : await db.query<{ state: string }>('SELECT state FROM repair WHERE site = $1 AND id = $2 FOR UPDATE',
        [user.site, request.id]);
  requireInput(target.rowCount === 1, 404, 'NOT_FOUND');
  await ensureSessionCurrent(db, user);
  const timestamp = now();
  const fingerprint = hash(JSON.stringify(request));
  const { rows: [prior] } = await db.query<{ fingerprint: string; id: string; revision: number; retry_until_ms: string }>(`
    SELECT fingerprint, repair_id AS id, revision, retry_until_ms FROM repair_plan_request
    WHERE site = $1 AND actor = $2 AND request_key = $3`, [user.site, user.member, key]);
  if (prior) {
    requireInput(prior.fingerprint === fingerprint, 409, 'KEY_REUSED');
    requireInput(timestamp < Number(prior.retry_until_ms), 409, 'RETRY_EXPIRED');
    return { status: 200, body: { id: prior.id, revision: prior.revision } };
  }

  let repairId: string;
  let kind: Kind;
  let revision = 1;
  let baseDueMs: number | null;
  let previousMs: number | null = null;
  let dueMs: number | null = request.dueMs;
  let sequence: number | null = null;
  if (request.action === 'CREATE') {
    requireInput(target.rows[0].state === 'ACTIVE', 404, 'NOT_FOUND');
    requireInput(request.dueMs > timestamp, 409, 'DEADLINE');
    repairId = await createRepair(request.equipment, request.description, timestamp);
    kind = 'PLANNED';
    baseDueMs = request.dueMs;
  } else {
    requireInput(target.rows[0].state === 'ASSIGNED', 409, 'STATE');
    repairId = request.id;
    const { rows: [plan] } = await db.query<Omit<PlanState, 'baseDueMs'> & { baseDueMs: string | null }>(`
      SELECT r.id, ${planColumns} FROM repair r LEFT JOIN repair_plan p ON (p.site, p.repair_id) = (r.site, r.id)
      WHERE r.site = $1 AND r.id = $2`, [user.site, repairId]);
    baseDueMs = plan.baseDueMs === null ? null : Number(plan.baseDueMs);
    const current = currentDeadline({ ...plan, baseDueMs });
    requireInput(!current.review, 409, 'REVIEW_REQUIRED');
    requireInput(plan.revision === request.revision, 409, 'STALE');
    revision += plan.revision;
    previousMs = current.deadline;
    kind = plan.kind;
    if (request.action === 'CONVERT') {
      if (cycleInstalled) await requireUnlinkedCycle(db, user.site, repairId);
      requireInput(request.kind !== kind, 409, 'KIND');
      kind = request.kind;
      if (kind === 'PLANNED' && previousMs === null) {
        requireInput(request.dueMs !== null && request.dueMs > timestamp, 409, 'DEADLINE');
        baseDueMs = request.dueMs;
      } else {
        requireInput(request.dueMs === null, 409, 'DEADLINE');
        dueMs = previousMs;
      }
    } else {
      requireInput(previousMs !== null && request.dueMs > previousMs && request.dueMs > timestamp, 409, 'DEADLINE');
      // Preserve the resolver's ordering if the server clock moves backwards.
      requireInput(current.history.every(event => typeof event.recorded === 'number' && event.recorded <= timestamp),
        409, 'DEADLINE');
      sequence = plan.history.reduce((max, event) => Math.max(max, event.sequence ?? 0), 0) + 1;
    }
  }

  await db.query(`INSERT INTO repair_plan (site, repair_id, kind, base_due_ms, revision) VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (site, repair_id) DO UPDATE
    SET kind = EXCLUDED.kind, base_due_ms = EXCLUDED.base_due_ms, revision = EXCLUDED.revision`,
  [user.site, repairId, kind, baseDueMs, revision]);
  const eventId = id();
  await db.query(`INSERT INTO repair_plan_event
    (id, site, repair_id, action, actor, at_ms, reason, kind, previous_ms, due_ms, revision, sequence, extension_id)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
  [eventId, user.site, repairId, request.action, user.member, timestamp, request.reason, kind, previousMs, dueMs,
    revision, sequence, request.action === 'EXTEND' ? eventId : null]);
  await db.query(`INSERT INTO repair_plan_request (site, actor, request_key, fingerprint, repair_id, revision, retry_until_ms)
    VALUES ($1, $2, $3, $4, $5, $6, $7)`,
  [user.site, user.member, key, fingerprint, repairId, revision, timestamp + RETRY_WINDOW_MS]);
  return { status: 201, body: { id: repairId, revision } };
}
