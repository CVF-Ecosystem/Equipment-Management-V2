import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { PoolClient } from 'pg';
import { hash, id, identifier, Rejected, requireInput, transact } from './http';
import type { Role, User } from './http';
import { memberNames } from './names';
import { admitPasswordWork, loginName, loginThrottle, newSecret, oneAtATime, passwordHash, refuseFor, sourceThrottle }
  from './passwords';
import type { Secret } from './passwords';
import { now } from './runtime';

const SESSION_MS = 8 * 60 * 60 * 1000;
const dummySalt = randomBytes(16);
const dummyHash = randomBytes(64);

type Credentials = { password_salt: Buffer; password_hash: Buffer };
type Membership = { site: string; member: string };
type IdentityAction = 'ACCOUNT_CREATE' | 'ACCOUNT_RENAME' | 'ACCOUNT_LOCK' | 'ACCOUNT_UNLOCK' | 'ACCOUNT_PASSWORD'
  | 'GRANT_CREATE' | 'GRANT_REVOKE';

export function validPassword(value: unknown): value is string {
  if (typeof value !== 'string' || !value || value.includes('\0')) return false;
  const bytes = Buffer.from(value);
  return bytes.length <= 1024 && bytes.toString('utf8') === value;
}

// Applies to passwords being set. Existing shorter ones still sign in.
export function validNewPassword(value: unknown): value is string {
  return validPassword(value) && [...value].length >= 8;
}

async function storeAccount(db: PoolClient, site: string, member: string, username: string, secret: Secret) {
  const result = await db.query(`INSERT INTO account(site, member, username, password_salt, password_hash)
    VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`, [site, member, username, secret.salt, secret.digest]);
  requireInput(result.rowCount === 1, 409, 'CONFLICT');
}

export async function initializeAccounts() {
  const supplied = process.env.B5_SEED_PASSWORD;
  delete process.env.B5_SEED_PASSWORD;
  await transact(async (db) => {
    const { rows: [schema] } = await db.query('SELECT seeded FROM b5_schema WHERE version = 1 FOR UPDATE');
    if (schema.seeded) return;
    const members = await db.query<Membership>('SELECT site, id AS member FROM member ORDER BY site, id');
    const invalid = new Error('B5_SEED_PASSWORD');
    let passwords: unknown;
    try {
      passwords = JSON.parse(supplied ?? '');
    } catch {
      throw invalid;
    }
    if (!passwords || typeof passwords !== 'object' || Array.isArray(passwords)) throw invalid;
    const mapping = passwords as Record<string, unknown>;
    if (Object.keys(mapping).length !== members.rowCount) throw invalid;
    const used = new Set<string>();
    for (const { site, member } of members.rows) {
      const password = mapping[member];
      if (!Object.hasOwn(mapping, member) || !validPassword(password) || used.has(password)) throw invalid;
      used.add(password);
      await storeAccount(db, site, member, member, await newSecret(password));
    }
    await db.query('UPDATE b5_schema SET seeded = true WHERE version = 1');
  });
}

// The password is checked outside any transaction. Nothing is trusted from that read until the
// session-creating transaction has seen the same salt and hash on a still active account.
async function openSession(db: PoolClient, site: string, username: string, secret: Secret) {
  const { rows: [account] } = await db.query<{ member: string; auth_version: number }>(`
    SELECT a.member, e.auth_version
    FROM member m JOIN employee e ON (e.site, e.id) = (m.site, m.employee)
    JOIN account a ON (a.site, a.member) = (m.site, m.id)
    WHERE a.site = $1 AND a.username = $2 AND a.password_salt = $3 AND a.password_hash = $4 AND m.active AND e.active
    FOR SHARE OF m, e, a`, [site, username, secret.salt, secret.digest]);
  requireInput(account, 401, 'SESSION');
  const token = randomBytes(32).toString('hex');
  const expiresAt = now() + SESSION_MS;
  await db.query(`INSERT INTO identity_session(token_hash, site, member, expires_ms, employee_version)
    VALUES ($1, $2, $3, $4, $5)`, [hash(token), site, account.member, expiresAt, account.auth_version]);
  return { token, expiresAt };
}

async function attemptLogin(name: string, source: string, site: string, username: string, password: string) {
  const account = await transact(async (db) => (await db.query<Credentials>(`
    SELECT a.password_salt, a.password_hash
    FROM member m JOIN employee e ON (e.site, e.id) = (m.site, m.employee)
    JOIN account a ON (a.site, a.member) = (m.site, m.id)
    WHERE a.site = $1 AND a.username = $2 AND m.active AND e.active`, [site, username])).rows[0]);
  // Unknown, locked and foreign names cost one computation and count like any other.
  const salt = account?.password_salt ?? dummySalt;
  const digest = await passwordHash(password, salt);
  if (!(timingSafeEqual(digest, account?.password_hash ?? dummyHash) && account)) {
    loginThrottle.fail(name, now());
    sourceThrottle.fail(source, now());
    throw new Rejected(401, 'SESSION');
  }
  const session = await transact((db) => openSession(db, site, username, { salt, digest }));
  loginThrottle.clear(name);
  return session;
}

// Refuses a blocked name or source, telling the longer of the two waits.
function refuseBlocked(name: string, source: string) {
  const time = now();
  refuseFor(Math.max(loginThrottle.left(name, time), sourceThrottle.left(source, time)));
}

export async function login(site: string, username: string, password: string, source: string) {
  const name = loginName(site, username);
  refuseBlocked(name, source);
  return oneAtATime(name, async () => {
    // Blocked meanwhile: refused before taking a place in the shared queue.
    refuseBlocked(name, source);
    return admitPasswordWork(async () => {
      // Checked again when the turn comes, so requests sent together cannot run past the limit.
      refuseBlocked(name, source);
      return attemptLogin(name, source, site, username, password);
    }, source);
  });
}

export async function identityUser(db: PoolClient, authorization: string | undefined, exclusive: boolean): Promise<User> {
  const token = authorization?.slice(7);
  requireInput(authorization?.startsWith('Bearer ') && token?.length === 64 && !/[^a-f0-9]/.test(token), 401, 'SESSION');
  requireInput(token, 401, 'SESSION');
  const sessionKey = hash(token);
  const { rows: [session] } = await db.query<Membership>(`SELECT site, member FROM identity_session
    WHERE token_hash = $1 AND revoked_ms IS NULL AND expires_ms > $2`, [sessionKey, now()]);
  requireInput(session, 401, 'SESSION');
  const { rows: [record] } = await db.query<{ role: Role; auth_version: number }>(`SELECT m.role, e.auth_version
    FROM member m JOIN employee e ON (e.site, e.id) = (m.site, m.employee)
    WHERE m.site = $1 AND m.id = $2 AND m.active AND e.active
    FOR ${exclusive ? 'UPDATE' : 'SHARE'} OF m FOR SHARE OF e`, [session.site, session.member]);
  requireInput(record, 401, 'SESSION');
  // Recheck after taking the member lock shared with login, account locking and logout.
  const current = await db.query(`SELECT 1 FROM identity_session
    WHERE token_hash = $1 AND revoked_ms IS NULL AND expires_ms > $2 AND employee_version = $3`,
  [sessionKey, now(), record.auth_version]);
  requireInput(current.rowCount === 1, 401, 'SESSION');
  return { ...session, role: record.role, sessionKey };
}

export async function ensureSessionCurrent(db: PoolClient, user: User) {
  const current = await db.query('SELECT 1 FROM identity_session WHERE token_hash = $1 AND expires_ms > $2',
    [user.sessionKey, now()]);
  requireInput(current.rowCount === 1, 401, 'SESSION');
}

export async function revokeSessions(db: PoolClient, site: string, member: string, timestamp: number, tokenHash: string | null = null) {
  return db.query<{ token_hash: string }>(`UPDATE identity_session SET revoked_ms = $3
    WHERE site = $1 AND member = $2 AND revoked_ms IS NULL AND ($4::text IS NULL OR token_hash = $4)
    RETURNING token_hash`, [site, member, timestamp, tokenHash]);
}

export async function logout(db: PoolClient, user: User, all: boolean) {
  return (await revokeSessions(db, user.site, user.member, now(), all ? null : user.sessionKey)).rows;
}

export async function recordChange(db: PoolClient, user: User, requestId: string, action: IdentityAction, target: string, timestamp: number) {
  await db.query(`INSERT INTO identity_event(site, actor, target, action, occurred_ms, request_id)
    VALUES ($1, $2, $3, $4, $5, $6)`, [user.site, user.member, target, action, timestamp, requestId]);
}

export async function listAccounts(db: PoolClient, user: User) {
  // canCreate: createAccount accepts only an active employee who has no member row yet.
  const { rows } = await db.query(`SELECT e.id AS employee, e.member_id AS member, a.username, e.role,
    COALESCE(m.active, false) AS active, e.active AS "employeeActive",
    to_jsonb(e)->>'display_name' AS name, e.active AND m.id IS NULL AS "canCreate"
    FROM employee e LEFT JOIN member m ON (m.site, m.id) = (e.site, e.member_id)
    LEFT JOIN account a ON (a.site, a.member) = (m.site, m.id)
    WHERE e.site = $1 AND e.role <> 'ACCOUNT_ADMIN' ORDER BY e.id`, [user.site]);
  return rows;
}

export async function createAccount(db: PoolClient, user: User, requestId: string, employee: string, username: string, secret: Secret) {
  const { rows: [target] } = await db.query<{ role: Role; member_id: string }>(`SELECT role, member_id FROM employee
    WHERE site = $1 AND id = $2 AND active FOR UPDATE`, [user.site, employee]);
  requireInput(target, 404, 'NOT_FOUND');
  requireInput(target.role !== 'ACCOUNT_ADMIN' && target.member_id !== user.member, 403, 'ROLE');
  const inserted = await db.query(`INSERT INTO member(site, id, role, employee) VALUES ($1, $2, $3, $4)
    ON CONFLICT DO NOTHING`, [user.site, target.member_id, target.role, employee]);
  requireInput(inserted.rowCount === 1, 409, 'CONFLICT');
  await storeAccount(db, user.site, target.member_id, username, secret);
  await ensureSessionCurrent(db, user);
  await recordChange(db, user, requestId, 'ACCOUNT_CREATE', target.member_id, now());
  return target.member_id;
}

export async function changeAccount(
  db: PoolClient, user: User, requestId: string, target: string, username: string | null,
) {
  requireInput(target !== user.member, 403, 'ROLE');
  const { rows: [account] } = await db.query<{ role: Role; active: boolean; username: string }>(`SELECT m.role, m.active, a.username
    FROM member m JOIN account a ON (a.site, a.member) = (m.site, m.id)
    WHERE m.site = $1 AND m.id = $2 FOR UPDATE OF m`, [user.site, target]);
  requireInput(account, 404, 'NOT_FOUND');
  requireInput(account.role !== 'ACCOUNT_ADMIN', 403, 'ROLE');
  await ensureSessionCurrent(db, user);
  const timestamp = now();
  if (username === null) {
    if (!account.active) return [];
    await db.query('UPDATE member SET active = false WHERE site = $1 AND id = $2', [user.site, target]);
    const revoked = await revokeSessions(db, user.site, target, timestamp);
    await recordChange(db, user, requestId, 'ACCOUNT_LOCK', target, timestamp);
    return revoked.rows;
  }
  if (username === account.username) return [];
  try {
    await db.query('UPDATE account SET username = $3 WHERE site = $1 AND member = $2', [user.site, target, username]);
  } catch (error) {
    if ((error as { code?: string }).code === '23505') throw new Rejected(409, 'CONFLICT');
    throw error;
  }
  await recordChange(db, user, requestId, 'ACCOUNT_RENAME', target, timestamp);
  return [];
}

export async function listGrants(db: PoolClient, user: User) {
  const { rows } = await db.query<{ id: string; member: string; equipment: string; startMs: number; endMs: number;
    reason: string; revokedMs: number | null; code: string }>(`SELECT g.id, g.member, g.equipment,
    g.starts_ms::double precision AS "startMs", g.ends_ms::double precision AS "endMs", g.reason,
    g.revoked_ms::double precision AS "revokedMs", e.code
    FROM equipment_grant g JOIN equipment e ON (e.site, e.id) = (g.site, g.equipment)
    WHERE g.site = $1 ORDER BY g.created_ms, g.id`, [user.site]);
  return rows;
}

// Who may be given a vehicle: the same people createGrant and the official assignment accept.
export async function assignableOperators(db: PoolClient, site: string) {
  const { rows } = await db.query<{ id: string }>(`SELECT m.id FROM member m
    JOIN employee e ON (e.site, e.id) = (m.site, m.employee) JOIN account a ON (a.site, a.member) = (m.site, m.id)
    WHERE m.site = $1 AND m.role = 'OPERATOR' AND m.active AND e.active ORDER BY m.id`, [site]);
  return rows.map(row => row.id);
}

// V03. A grant revoked before its end is revoked, also when the vehicle's departure ended it.
function grantState(grant: { startMs: number; endMs: number; revokedMs: number | null }, at: number) {
  if (grant.revokedMs !== null && grant.revokedMs < grant.endMs) return 'REVOKED';
  if (at < grant.startMs) return 'UPCOMING';
  return at < grant.endMs ? 'ACTIVE' : 'ENDED';
}

// The grants of the site with what the page needs to add one, each state judged by the server's time.
export async function grantOverview(db: PoolClient, user: User) {
  const items = await listGrants(db, user);
  const { rows: [{ catalog }] } = await db.query("SELECT to_regclass('public.catalog_equipment') IS NOT NULL AS catalog");
  const { rows: vehicles } = await db.query(`SELECT e.id, e.code${catalog ? ', c.name' : ''} FROM equipment e
    ${catalog ? 'LEFT JOIN catalog_equipment c ON (c.site, c.equipment) = (e.site, e.id)' : ''}
    WHERE e.site = $1 AND e.lifecycle = 'ACTIVE' ORDER BY e.code, e.id`, [user.site]);
  const operators = await assignableOperators(db, user.site);
  const nowMs = now();
  return { items: items.map(grant => ({ ...grant, state: grantState(grant, nowMs) })), nowMs, operators, vehicles,
    ...await memberNames(db, user.site, [...operators, ...items.map(grant => grant.member)]) };
}

export async function createGrant(
  db: PoolClient, user: User, requestId: string, member: string, equipment: string, start: number, end: number, reason: string,
) {
  const target = await db.query(`SELECT 1 FROM member m JOIN employee e ON (e.site, e.id) = (m.site, m.employee)
    JOIN account a ON (a.site, a.member) = (m.site, m.id)
    WHERE m.site = $1 AND m.id = $2 AND m.role = 'OPERATOR' AND m.active AND e.active FOR SHARE OF m, e`,
  [user.site, member]);
  requireInput(target.rowCount === 1, 404, 'NOT_FOUND');
  const asset = await db.query(`SELECT 1 FROM equipment
    WHERE site = $1 AND id = $2 AND lifecycle = 'ACTIVE' FOR SHARE`, [user.site, equipment]);
  requireInput(asset.rowCount === 1, 404, 'NOT_FOUND');
  await ensureSessionCurrent(db, user);
  const grant = id();
  const timestamp = now();
  await db.query(`INSERT INTO equipment_grant(site, id, member, equipment, starts_ms, ends_ms, reason, created_by, created_ms)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`, [user.site, grant, member, equipment, start, end, reason, user.member, timestamp]);
  await recordChange(db, user, requestId, 'GRANT_CREATE', grant, timestamp);
  return grant;
}

export async function revokeGrant(db: PoolClient, user: User, requestId: string, grant: string) {
  const { rows: [entry] } = await db.query<{ revoked_ms: string | null }>(`SELECT revoked_ms FROM equipment_grant
    WHERE site = $1 AND id = $2 FOR UPDATE`, [user.site, grant]);
  requireInput(entry, 404, 'NOT_FOUND');
  if (entry.revoked_ms !== null) return;
  await ensureSessionCurrent(db, user);
  const timestamp = now();
  await db.query('UPDATE equipment_grant SET revoked_ms = $3, revoked_by = $4 WHERE site = $1 AND id = $2',
    [user.site, grant, timestamp, user.member]);
  await recordChange(db, user, requestId, 'GRANT_REVOKE', grant, timestamp);
}
