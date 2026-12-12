import type { PoolClient } from 'pg';
import { id, requireInput } from './http';
import type { Result, User } from './http';
import { ensureSessionCurrent } from './identity';
import { now } from './runtime';

const RETRY_WINDOW_MS = 86_400_000;

export async function appendRepairNote(
  db: PoolClient, user: User, repairId: string, text: string, key: string,
): Promise<Result> {
  // Share the repair lock with closure and the equipment lock with transfer and retirement.
  const { rows: [repair] } = await db.query<{ assignee: string | null; state: string }>(`
    SELECT r.assignee, r.state
    FROM repair r JOIN equipment e ON (e.site, e.id) = (r.site, r.equipment)
    WHERE r.site = $1 AND r.id = $2 AND e.lifecycle = 'ACTIVE'
    FOR UPDATE OF r FOR SHARE OF e`, [user.site, repairId]);
  requireInput(repair, 404, 'NOT_FOUND');
  requireInput(repair.assignee === user.member, 403, 'ASSIGNEE');
  await ensureSessionCurrent(db, user);

  const { rows: [prior] } = await db.query<{
    id: string; repair_id: string; at_ms: string; text: string;
  }>(`SELECT id, repair_id, at_ms, text FROM repair_note
    WHERE site = $1 AND actor = $2 AND request_key = $3`, [user.site, user.member, key]);
  const timestamp = now();
  if (prior) {
    const atMs = Number(prior.at_ms);
    requireInput(prior.repair_id === repairId && prior.text === text, 409, 'KEY_REUSED');
    requireInput(timestamp - atMs < RETRY_WINDOW_MS, 409, 'RETRY_EXPIRED');
    return { status: 200, body: { id: prior.id, actor: user.member, atMs, text: prior.text } };
  }

  requireInput(repair.state === 'ASSIGNED', 409, 'STATE');
  const result = { id: id(), actor: user.member, atMs: timestamp, text };
  await db.query(`INSERT INTO repair_note (site, id, repair_id, actor, at_ms, text, request_key)
    VALUES ($1, $2, $3, $4, $5, $6, $7)`, [user.site, result.id, repairId, result.actor, result.atMs, text, key]);
  return { status: 201, body: result };
}
