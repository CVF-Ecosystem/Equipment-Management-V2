import type { PoolClient } from 'pg';
import { requireInput } from './http';
import type { User } from './http';

// Stored results of the ticket and photo operations, keyed by the caller's Idempotency-Key.
export type Operation = 'photo' | 'report' | 'assign' | 'close' | 'reassign';

export async function lockRequest(db: PoolClient, user: User, operation: Operation | 'journal' | 'plan' | 'cycle' | 'batch' | 'checklist', key: string) {
  // Serialize attempts for the same key, including when no result row exists yet.
  const scope = `${user.site}:${user.member}:${operation}:${key}`;
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [scope]);
}

export async function priorRequest(
  db: PoolClient, user: User, operation: Operation, key: string, fingerprint: string, timestamp: number,
) {
  const { rows: [prior] } = await db.query<{
    fingerprint: string; response: object; retry_until_ms: string; photo_id: string | null;
  }>(`SELECT fingerprint, response, retry_until_ms, photo_id FROM request_result
    WHERE site = $1 AND actor = $2 AND operation = $3 AND request_key = $4`,
  [user.site, user.member, operation, key]);
  if (prior) {
    requireInput(prior.fingerprint === fingerprint, 409, 'KEY_REUSED');
    requireInput(timestamp < Number(prior.retry_until_ms), 409, 'RETRY_EXPIRED');
  }
  return prior;
}
