import type { PoolClient } from 'pg';
import { hash, identifier, note, requireInput } from './http';
import type { Result, User } from './http';
import { ensureSessionCurrent } from './identity';
import { lockRequest, priorRequest } from './requests';
import { now } from './runtime';

const DAY_MS = 86_400_000;

export type Reassignment = { version: number; assignee: string; reason: string };

export function parseReassignment(data: Record<string, unknown>): Reassignment {
  const { version, assignee, reason } = data;
  requireInput(Object.keys(data).length === 3 && typeof version === 'number' && Number.isInteger(version) && version >= 1);
  requireInput(identifier(assignee) && typeof reason === 'string');
  const trimmed = reason.trim();
  requireInput(note(trimmed));
  return { version, assignee, reason: trimmed };
}

export async function reassignRepair(
  db: PoolClient, user: User, repairId: string, data: Reassignment, key: string, requestId: string,
): Promise<Result> {
  await lockRequest(db, user, 'reassign', key);
  // Closure and journal writes lock the same row, so exactly one side of a race wins.
  const { rows: [repair] } = await db.query<{ state: string; version: number; assignee: string | null }>(
    'SELECT state, version, assignee FROM repair WHERE site = $1 AND id = $2 FOR UPDATE', [user.site, repairId]);
  requireInput(repair, 404, 'NOT_FOUND');
  await ensureSessionCurrent(db, user);
  const timestamp = now();
  const fingerprint = hash(JSON.stringify([repairId, data.version, data.assignee, data.reason]));
  const prior = await priorRequest(db, user, 'reassign', key, fingerprint, timestamp);
  if (prior) return { status: 200, body: prior.response };

  requireInput(data.version === repair.version, 409, 'STALE');
  requireInput(repair.state === 'ASSIGNED', 409, 'STATE');
  requireInput(data.assignee !== repair.assignee, 409, 'SAME_ASSIGNEE');
  // The previous technician is not checked: their account may already be locked.
  const technician = await db.query(`SELECT 1 FROM member m
    JOIN employee e ON (e.site, e.id) = (m.site, m.employee) AND e.active
    WHERE m.site = $1 AND m.id = $2 AND m.active AND m.role = 'TECH' FOR SHARE OF m, e`, [user.site, data.assignee]);
  requireInput(technician.rowCount === 1, 404, 'TECH');
  const { rows: [updated] } = await db.query<{ id: string; state: string; version: number }>(`UPDATE repair
    SET assignee = $3, reassignments = reassignments + 1, version = version + 1
    WHERE site = $1 AND id = $2 RETURNING id, state, version`, [user.site, repairId, data.assignee]);
  await db.query(`INSERT INTO event(site, repair_id, version, actor, action, occurred_ms, request_id,
      reason, previous_assignee, assignee)
    VALUES ($1, $2, $3, $4, 'REASSIGN', $5, $6, $7, $8, $9)`,
  [user.site, repairId, updated.version, user.member, timestamp, requestId, data.reason, repair.assignee, data.assignee]);
  await db.query(`INSERT INTO request_result(site, actor, operation, request_key, fingerprint, repair_id, version, response, retry_until_ms)
    VALUES ($1, $2, 'reassign', $3, $4, $5, $6, $7, $8)`,
  [user.site, user.member, key, fingerprint, repairId, updated.version, updated, timestamp + DAY_MS]);
  return { status: 200, body: updated };
}
