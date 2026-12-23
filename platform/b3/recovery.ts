import type { PoolClient } from 'pg';
import { requireInput } from './http';
import type { Role, User } from './http';
import { ensureSessionCurrent, recordChange, revokeSessions } from './identity';
import type { Secret } from './passwords';
import { now } from './runtime';

// The account to recover: same site, not the administrator, not an account administrator.
async function recoverable(db: PoolClient, user: User, target: string) {
  requireInput(target !== user.member, 403, 'ROLE');
  const { rows: [account] } = await db.query<{ role: Role; active: boolean; username: string }>(`
    SELECT m.role, m.active, a.username FROM member m
    JOIN account a ON (a.site, a.member) = (m.site, m.id)
    WHERE m.site = $1 AND m.id = $2 FOR UPDATE OF m, a`, [user.site, target]);
  requireInput(account, 404, 'NOT_FOUND');
  requireInput(account.role !== 'ACCOUNT_ADMIN', 403, 'ROLE');
  await ensureSessionCurrent(db, user);
  return account;
}

export async function unlockAccount(db: PoolClient, user: User, requestId: string, target: string) {
  const account = await recoverable(db, user, target);
  const timestamp = now();
  let revoked: { token_hash: string }[] = [];
  if (!account.active) {
    // Sessions from before the lock stay ended. The employee record is left as it is.
    revoked = (await revokeSessions(db, user.site, target, timestamp)).rows;
    await db.query('UPDATE member SET active = true WHERE site = $1 AND id = $2', [user.site, target]);
  }
  await recordChange(db, user, requestId, 'ACCOUNT_UNLOCK', target, timestamp);
  return { username: account.username, revoked };
}

export async function resetPassword(db: PoolClient, user: User, requestId: string, target: string, secret: Secret) {
  const account = await recoverable(db, user, target);
  const timestamp = now();
  await db.query('UPDATE account SET password_salt = $3, password_hash = $4, reset_ms = $5 WHERE site = $1 AND member = $2',
    [user.site, target, secret.salt, secret.digest, timestamp]);
  const revoked = (await revokeSessions(db, user.site, target, timestamp)).rows;
  await recordChange(db, user, requestId, 'ACCOUNT_PASSWORD', target, timestamp);
  return { username: account.username, revoked };
}
