import 'reflect-metadata';
import { Controller, Get, Module, Param, Post, Req, Res } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { randomBytes, randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { MIMEType } from 'node:util';
import { crc32, inflateSync } from 'node:zlib';
import type { PoolClient } from 'pg';
import { files, log, matches, now, pool, port, ready, sessionMode, webRoot } from './runtime';
import { hash, id, identifier, note, Rejected, requireInput, transact } from './http';
import type { BusinessRole, Result, Role, User } from './http';
import {
  changeAccount, createAccount, createGrant, ensureSessionCurrent, identityUser, initializeAccounts,
  listAccounts, listGrants, login, logout, revokeGrant, validPassword,
} from './identity';
import { confirmImport, importStatus, previewImport } from './catalog-import';
import { change, decide, overview } from './life';
import { workshopOverview } from './workshop';
import { appendRepairNote } from './journal';
import { parsePlanRequest, planOverview, writePlan } from './plan';
import { completeLinkedCycle, cycleOverview, parseCycleRequest, writeCycle } from './cycle';
import { batchOverview, writeBatch } from './batch';

const DAY_MS = 86_400_000;
const PNG_LIMIT = 64 * 1024;
const PNG_BODY_LIMIT = 68 * 1024;
const PNG_PIXELS_LIMIT = 256 * 1024;
// The largest allowed JSON workbook can contain 2,600 cells using escaped Unicode.
const IMPORT_BODY_LIMIT = 7 * 1024 * 1024;

type Operation = 'photo' | 'report' | 'assign' | 'close';
type Body = Record<string, unknown>;
type Repair = { id: string; state: 'REPORTED' | 'ASSIGNED' | 'CLOSED'; version: number };
type Reply = ServerResponse & { status(code: number): Reply; json(body: object): void };
type Cursor = { scope: string; value: string; id: string };

const cursors = new Map<string, Map<string, Cursor>>();
let importInstalled = false;
let lifeInstalled = false;
let journalInstalled = false;
let planInstalled = false;
let cycleInstalled = false;
let batchInstalled = false;
let offlineInstalled = false;

function query(request: IncomingMessage) {
  return new URL(request.url ?? '/', 'http://localhost').searchParams;
}

function noQuery(request: IncomingMessage) {
  requireInput(query(request).size === 0);
}

function paginate(request: IncomingMessage, user: User, scope: string) {
  const params = query(request);
  for (const key of params.keys()) {
    requireInput((key === 'cursor' || key === 'limit') && params.getAll(key).length === 1);
  }
  const limit = params.get('limit') ?? '25';
  requireInput(limit.length <= 3 && !/\D/.test(limit) && Number(limit) >= 1 && Number(limit) <= 100);
  scope = `${user.site}:${user.role}:${scope}`;
  let store = cursors.get(user.sessionKey);
  if (!store) {
    store = new Map();
    cursors.set(user.sessionKey, store);
  }
  const token = params.get('cursor');
  const cursor = token === null ? undefined : store.get(token);
  requireInput(token === null || cursor?.scope === scope, 400, 'CURSOR');
  return { limit: Number(limit), cursor, store, scope };
}

function page<T extends { id: string }>(rows: T[], paging: ReturnType<typeof paginate>, sortValue: (row: T) => string) {
  const items = rows.slice(0, paging.limit);
  if (rows.length <= paging.limit) return { items };

  const last = items[items.length - 1];
  if (paging.store.size >= 128) {
    const oldest = paging.store.keys().next().value;
    if (oldest !== undefined) paging.store.delete(oldest);
  }
  const nextCursor = id();
  paging.store.set(nextCursor, { scope: paging.scope, value: sortValue(last), id: last.id });
  return { items, nextCursor };
}

async function authenticated(db: PoolClient, request: IncomingMessage, exclusive = false): Promise<User> {
  const token = request.headers.authorization;
  if (sessionMode === 'identity') return identityUser(db, token, exclusive);
  const match = token?.match(/^Bearer ([AB])-([OMT])$/);
  requireInput(match && token === match[0], 401, 'SESSION');
  const [, site, suffix] = match;
  const member = `${site}-${suffix}`;
  const { rows: [entry] } = await db.query<{ role: BusinessRole }>(
    'SELECT role FROM member WHERE site = $1 AND id = $2 AND active FOR SHARE', [site, member],
  );
  requireInput(entry, 401, 'INACTIVE');
  return { site, member, role: entry.role, sessionKey: member };
}

function operational(user: User) {
  requireInput(user.role === 'OPERATOR' || user.role === 'MANAGER' || user.role === 'TECH', 403, 'ROLE');
}

function timedAccess(actor: string, time: string, lock: boolean) {
  if (sessionMode !== 'identity') return '';
  const official = importInstalled ? `OR EXISTS (
    SELECT 1 FROM catalog_assignment a JOIN employee p ON (p.site, p.id) = (a.site, a.employee)
    WHERE a.site = e.site AND p.member_id = ${actor} AND a.equipment = e.id
      AND a.starts_ms <= ${time}::bigint AND a.ends_ms > ${time}::bigint
      ${lifeInstalled ? 'AND a.cancelled_ms IS NULL' : ''}
    ${lock ? 'FOR SHARE OF a' : ''}
  )` : '';
  return `OR (e.lifecycle = 'ACTIVE' AND (EXISTS (
    SELECT 1 FROM equipment_grant g WHERE g.site = e.site AND g.member = ${actor} AND g.equipment = e.id
      AND g.starts_ms <= ${time}::bigint AND g.ends_ms > ${time}::bigint
      AND (g.revoked_ms IS NULL OR g.revoked_ms > ${time}::bigint)
      ${lock ? 'FOR SHARE OF g' : ''}
  ) ${official}))`;
}

function equipmentVisibility(role: string, actor: string, time: string, lockGrants = false) {
  return `(
    ${role}::text = 'MANAGER'
    OR (${role} = 'OPERATOR' AND (EXISTS (
      SELECT 1 FROM operator_equipment a WHERE a.site = e.site AND a.actor = ${actor} AND a.equipment = e.id
    ) ${timedAccess(actor, time, lockGrants)}))
    OR (${role} = 'TECH' AND EXISTS (
      SELECT 1 FROM repair r WHERE r.site = e.site AND r.equipment = e.id AND r.assignee = ${actor}
    ))
  )`;
}

async function equipmentAccess(db: PoolClient, user: User, equipment: string, activeOnly: boolean, timestamp: number) {
  if (lifeInstalled) {
    // Obtain a fresh snapshot of assignments after any concurrent transfer or change.
    await db.query('SELECT 1 FROM equipment WHERE site=$1 AND id=$2 FOR SHARE',[user.site,equipment]);
  }
  const values: unknown[] = [user.site, equipment, activeOnly, user.role, user.member];
  if (sessionMode === 'identity') values.push(timestamp);
  const { rowCount } = await db.query(`
    SELECT 1 FROM equipment e WHERE e.site = $1 AND e.id = $2
      AND (NOT $3::boolean OR e.lifecycle = 'ACTIVE')
      ${lifeInstalled ? "AND (e.lifecycle <> 'RETIRED' OR $4 = 'MANAGER')" : ''}
      AND ($4::text <> 'OPERATOR' OR EXISTS (
        SELECT 1 FROM operator_equipment a WHERE a.site = e.site AND a.actor = $5 AND a.equipment = e.id
        ${sessionMode === 'identity' ? 'FOR SHARE OF a' : ''}
      ) ${timedAccess('$5', '$6', true)})
    FOR SHARE OF e`, values);
  requireInput(rowCount === 1, 404, 'NOT_FOUND');
}

async function readBytes(request: IncomingMessage, maximum: number) {
  const length = request.headers['content-length'];
  requireInput(length === undefined || Number(length) <= maximum, 413, 'SIZE');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > maximum) {
      request.resume();
      throw new Rejected(413, 'SIZE');
    }
    chunks.push(bytes);
  }
  requireInput(size > 0);
  return Buffer.concat(chunks, size);
}

async function readJson(request: IncomingMessage, limit = 16_384): Promise<Body> {
  const type = request.headers['content-type']?.split(';')[0].trim().toLowerCase();
  requireInput(type === 'application/json', 415, 'TYPE');
  const bytes = await readBytes(request, limit);
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new Rejected(400, 'INVALID');
  }
  requireInput(data !== null && typeof data === 'object' && !Array.isArray(data));
  return data as Body;
}

function parseMime(value: string) {
  try {
    return new MIMEType(value);
  } catch {
    return undefined;
  }
}

function checkPng(data: Buffer) {
  requireInput(data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')), 415, 'TYPE');
  const chunks: { type: string; bytes: Buffer }[] = [];
  for (let offset = 8; offset < data.length;) {
    requireInput(chunks.length < 4 && offset + 12 <= data.length, 415, 'TYPE');
    const stop = offset + 8 + data.readUInt32BE(offset);
    requireInput(stop + 4 <= data.length, 415, 'TYPE');
    const crc = crc32(data.subarray(offset + 4, stop));
    requireInput(crc === data.readUInt32BE(stop), 415, 'TYPE');
    chunks.push({ type: data.toString('latin1', offset + 4, offset + 8), bytes: data.subarray(offset + 8, stop) });
    offset = stop + 4;
  }
  const types = chunks.map(({ type }) => type).join(',');
  requireInput(types === 'IHDR,IDAT,IEND' || types === 'IHDR,tEXt,IDAT,IEND', 415, 'TYPE');
  if (chunks.length === 4) {
    const text = chunks[1].bytes.toString('latin1');
    requireInput(text.startsWith('Sample\0') && !/[^x]/.test(text.slice(7)), 415, 'TYPE');
  }
  const header = chunks[0].bytes;
  requireInput(header.length === 13 && chunks.at(-1)?.bytes.length === 0, 415, 'TYPE');
  const width = header.readUInt32BE(0);
  const height = header.readUInt32BE(4);
  requireInput(width > 0 && height > 0 && header.subarray(8).equals(Buffer.from([8, 2, 0, 0, 0])), 415, 'TYPE');
  const stride = 1 + width * 3;
  const size = height * stride;
  requireInput(size <= PNG_PIXELS_LIMIT, 413, 'SIZE');
  const compressed = chunks[chunks.length - 2].bytes;
  let pixels: Buffer;
  let consumed: number;
  try {
    // Node returns the engine alongside the buffer when info is true.
    const output = inflateSync(compressed, { maxOutputLength: size + 1, info: true }) as unknown as {
      buffer: Buffer; engine: { bytesWritten: number };
    };
    pixels = output.buffer;
    consumed = output.engine.bytesWritten;
  } catch {
    throw new Rejected(415, 'TYPE');
  }
  requireInput(pixels.length === size && consumed === compressed.length, 415, 'TYPE');
  for (let offset = 0; offset < size; offset += stride) requireInput(pixels[offset] === 0, 415, 'TYPE');
}

async function readPhoto(request: IncomingMessage) {
  const type = parseMime(request.headers['content-type'] ?? '');
  requireInput(type?.essence === 'multipart/form-data', 415, 'TYPE');
  const boundary = type.params.get('boundary');
  requireInput(boundary && boundary.length <= 70 && !/[^A-Za-z0-9_.-]/.test(boundary));
  const delimiter = `--${boundary}`;
  const start = Buffer.from(`${delimiter}\r\n`);
  const end = Buffer.from(`\r\n${delimiter}--`);
  const body = await readBytes(request, PNG_BODY_LIMIT);
  const raw = body.subarray(0, body.subarray(-2).equals(Buffer.from('\r\n')) ? -2 : body.length);
  requireInput(raw.subarray(0, start.length).equals(start) && raw.subarray(-end.length).equals(end));
  const part = raw.subarray(start.length, -end.length);
  const headersEnd = part.indexOf('\r\n\r\n');
  requireInput(headersEnd > 0 && headersEnd <= 4096 && !part.includes(`\r\n${delimiter}`));
  const headers = new Map<string, string>();
  for (const line of part.subarray(0, headersEnd).toString('latin1').split('\r\n')) {
    const field = line.match(/^([A-Za-z-]+):[ \t]*(.*)$/);
    requireInput(field);
    const name = field[1].toLowerCase();
    requireInput(!headers.has(name));
    headers.set(name, field[2]);
  }
  const disposition = parseMime(`application/${headers.get('content-disposition') ?? ''}`);
  requireInput(disposition?.essence === 'application/form-data' && disposition.params.get('name') === 'file');
  requireInput(disposition.params.get('filename'));
  requireInput(parseMime(headers.get('content-type') ?? '')?.essence === 'image/png', 415, 'TYPE');
  const photo = part.subarray(headersEnd + 4);
  requireInput(photo.length > 0);
  requireInput(photo.length <= PNG_LIMIT, 413, 'SIZE');
  checkPng(photo);
  return photo;
}

async function execute(reply: Reply, operation: string, work: (requestId: string) => Promise<Result>) {
  const requestId = randomUUID();
  const start = performance.now();
  let status: number;
  let body: object;
  reply.setHeader('X-Request-Id', requestId);
  reply.setHeader('Cache-Control', 'no-store');
  try {
    ({ status, body } = await work(requestId));
  } catch (error) {
    const rejection = error instanceof Rejected ? error : new Rejected(500, 'INTERNAL');
    status = rejection.status;
    body = { code: rejection.code, message: rejection.code, requestId };
  }
  log({ event: 'http', operation, status, requestId, durationMs: Math.round(performance.now() - start) });
  reply.status(status).json(body);
}

async function business(
  request: IncomingMessage, reply: Reply, operation: string,
  work: (db: PoolClient, user: User, requestId: string) => Promise<Result>,
  options: { identity?: boolean; exclusive?: boolean } = {},
) {
  await execute(reply, operation, (requestId) => transact(async (db) => {
    requireInput(!options.identity || sessionMode === 'identity', 401, 'SESSION');
    return work(db, await authenticated(db, request, options.exclusive), requestId);
  }));
}

async function photoUpload(db: PoolClient, user: User, request: IncomingMessage): Promise<Result> {
  requireInput(user.role === 'OPERATOR', 403, 'ROLE');
  noQuery(request);
  const key = request.headers['idempotency-key'];
  requireInput(identifier(key));
  const contents = await readPhoto(request);
  const fingerprint = hash(contents);
  await lockRequest(db, user, 'photo', key);
  if (sessionMode === 'identity') await ensureSessionCurrent(db, user);
  const timestamp = now();
  const prior = await priorRequest(db, user, 'photo', key, fingerprint, timestamp);
  if (prior) {
    requireInput(prior.photo_id && await matches(prior.photo_id, fingerprint), 409, 'PHOTO_UNAVAILABLE');
    return { status: 200, body: prior.response };
  }

  const photoId = id();
  const result = { id: photoId };
  // Write the immutable file first. An interruption can leave an unreferenced file for reconciliation.
  await writeFile(join(files, `${photoId}.png`), contents, { flag: 'wx', flush: true });
  await db.query(`INSERT INTO photo(site, id, owner, digest, retry_until_ms) VALUES ($1, $2, $3, $4, $5)`,
    [user.site, photoId, user.member, fingerprint, timestamp + DAY_MS]);
  await db.query(`INSERT INTO request_result(site, actor, operation, request_key, fingerprint, photo_id, response, retry_until_ms)
    VALUES ($1, $2, 'photo', $3, $4, $5, $6, $7)`,
    [user.site, user.member, key, fingerprint, photoId, result, timestamp + DAY_MS]);
  return { status: 201, body: result };
}

async function lockRequest(db: PoolClient, user: User, operation: Operation | 'journal' | 'plan' | 'cycle' | 'batch', key: string) {
  // Serialize attempts for the same key, including when no result row exists yet.
  const scope = `${user.site}:${user.member}:${operation}:${key}`;
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [scope]);
}

async function priorRequest(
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

async function createRepair(db: PoolClient, user: User, data: Body, timestamp: number, requestId: string): Promise<Repair> {
  const attachmentIds = data.attachmentIds === undefined ? [] : data.attachmentIds;
  requireInput(Array.isArray(attachmentIds) && attachmentIds.length <= 5 && attachmentIds.every(identifier));
  requireInput(new Set(attachmentIds).size === attachmentIds.length);
  const repairId = id();
  const { rows: [repair] } = await db.query<Repair>(`INSERT INTO repair
    (site, id, equipment, reporter, description, state, version, opened_ms)
    VALUES ($1, $2, $3, $4, $5, 'REPORTED', 1, $6) RETURNING id, state, version`,
  [user.site, repairId, data.equipmentId, user.member, data.description, timestamp]);

  // Acquire draft locks in a consistent order across all requests.
  for (const photoId of [...attachmentIds].sort()) {
    const { rows: [photo] } = await db.query<{ digest: string }>(`SELECT digest FROM photo
      WHERE site = $1 AND id = $2 AND owner = $3 AND repair_id IS NULL AND retry_until_ms > $4 FOR UPDATE`,
    [user.site, photoId, user.member, timestamp]);
    requireInput(photo && await matches(photoId, photo.digest), 409, 'PHOTO_UNAVAILABLE');
    await db.query('UPDATE photo SET repair_id = $3 WHERE site = $1 AND id = $2', [user.site, photoId, repairId]);
    await db.query('INSERT INTO jobs(site, photo_id, request_id) VALUES ($1, $2, $3)', [user.site, photoId, requestId]);
  }
  return repair;
}

async function recordRepairEvent(
  db: PoolClient, user: User, repair: Repair, action: 'report' | 'assign' | 'close', timestamp: number, requestId: string,
) {
  await db.query(`INSERT INTO event(site, repair_id, version, actor, action, occurred_ms, request_id)
    VALUES ($1, $2, $3, $4, $5, $6, $7)`,
  [user.site, repair.id, repair.version, user.member, action.toUpperCase(), timestamp, requestId]);
}

async function changeRepair(
  db: PoolClient, user: User, repair: Repair, action: 'assign' | 'close', data: Body, timestamp: number,
): Promise<Repair> {
  const field = action === 'assign' ? 'assignee' : 'work';
  requireInput(Object.keys(data).length === 2 && Object.hasOwn(data, field));
  requireInput(typeof data.version === 'number' && Number.isInteger(data.version) && data.version >= 1);
  requireInput(data.version === repair.version, 409, 'STALE');
  if (action === 'assign') {
    requireInput(identifier(data.assignee));
    requireInput(repair.state === 'REPORTED', 409, 'STATE');
    if (sessionMode === 'synthetic') {
      const { rowCount } = await db.query(`SELECT 1 FROM member
        WHERE site = $1 AND id = $2 AND active AND role = 'TECH' FOR SHARE`, [user.site, data.assignee]);
      requireInput(rowCount === 1, 404, 'TECH');
    }
    const { rows: [updated] } = await db.query<Repair>(`UPDATE repair SET assignee = $3, state = 'ASSIGNED', version = version + 1
      WHERE site = $1 AND id = $2 RETURNING id, state, version`, [user.site, repair.id, data.assignee]);
    return updated;
  }
  requireInput(note(data.work));
  requireInput(repair.state === 'ASSIGNED', 409, 'STATE');
  // The row is locked and authorized. Compare the exact timestamp being stored.
  const { rows: [updated] } = await db.query<Repair>(`UPDATE repair SET work = $3, closed_ms = $4, state = 'CLOSED', version = version + 1
    WHERE site = $1 AND id = $2 AND opened_ms <= $4 RETURNING id, state, version`, [user.site, repair.id, data.work, timestamp]);
  requireInput(updated, 409, 'TIME_ORDER');
  return updated;
}

async function repairWrite(
  db: PoolClient, user: User, requestId: string, request: IncomingMessage, action: 'report' | 'assign' | 'close', repairId?: string,
): Promise<Result> {
  const role = { report: 'OPERATOR', assign: 'MANAGER', close: 'TECH' }[action];
  requireInput(user.role === role, 403, 'ROLE');
  noQuery(request);
  const key = request.headers['idempotency-key'];
  requireInput(identifier(key));
  const data = await readJson(request);
  await lockRequest(db, user, action, key);
  let current: (Repair & { assignee: string | null }) | undefined;
  let reportedEquipment: string | undefined;
  if (action === 'report') {
    requireInput(Object.keys(data).every((key) => ['equipmentId', 'description', 'attachmentIds'].includes(key)));
    requireInput(identifier(data.equipmentId) && note(data.description));
    reportedEquipment = data.equipmentId;
    const accessTime = now();
    await equipmentAccess(db, user, reportedEquipment, true, accessTime);
    if (sessionMode === 'identity' && now() !== accessTime) {
      await equipmentAccess(db, user, reportedEquipment, true, now());
    }
  } else {
    requireInput(identifier(repairId));
    const { rows } = await db.query<Repair & { assignee: string | null }>(`SELECT id, state, version, assignee FROM repair
      WHERE site = $1 AND id = $2 FOR UPDATE`, [user.site, repairId]);
    current = rows[0];
    requireInput(current, 404, 'NOT_FOUND');
    requireInput(action !== 'close' || current.assignee === user.member, 403, 'ASSIGNEE');
    if (action === 'assign' && sessionMode === 'identity') {
      requireInput(identifier(data.assignee));
      const { rowCount } = await db.query(`SELECT 1 FROM member m
        JOIN employee e ON (e.site, e.id) = (m.site, m.employee) AND e.active
        WHERE m.site = $1 AND m.id = $2 AND m.active AND m.role = 'TECH' FOR SHARE OF m, e`, [user.site, data.assignee]);
      requireInput(rowCount === 1, 404, 'TECH');
    }
  }

  // Canonicalize object property order while preserving array order and field presence.
  const ordered = Object.entries(data).sort(([left], [right]) => left.localeCompare(right));
  const fingerprint = hash(JSON.stringify([repairId ?? null, ordered]));
  if (sessionMode === 'identity') await ensureSessionCurrent(db, user);
  const timestamp = now();
  const prior = await priorRequest(db, user, action, key, fingerprint, timestamp);
  if (prior) return { status: 200, body: prior.response };

  let repair: Repair;
  if (action === 'report') {
    repair = await createRepair(db, user, data, timestamp, requestId);
    if (sessionMode === 'identity') {
      requireInput(reportedEquipment);
      await ensureSessionCurrent(db, user);
      await equipmentAccess(db, user, reportedEquipment, true, now());
    }
  } else {
    requireInput(current, 404, 'NOT_FOUND');
    repair = await changeRepair(db, user, current, action, data, timestamp);
    if (action === 'close' && cycleInstalled) {
      const work = data.work;
      requireInput(note(work));
      await completeLinkedCycle(db, user, repair.id, timestamp, work);
    }
  }
  await recordRepairEvent(db, user, repair, action, timestamp, requestId);
  await db.query(`INSERT INTO request_result(site, actor, operation, request_key, fingerprint, repair_id, version, response, retry_until_ms)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
  [user.site, user.member, action, key, fingerprint, repair.id, repair.version, repair, timestamp + DAY_MS]);
  return { status: action === 'report' ? 201 : 200, body: repair };
}

function sessionView({ site, member, role }: User) {
  return { site, member, role };
}

function fields(body: Body, ...names: string[]) {
  requireInput(Object.keys(body).length === names.length && names.every((name) => Object.hasOwn(body, name)));
}

function validTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

const ok = { status: 200, body: { ok: true } };

async function identityBusiness(
  request: IncomingMessage, reply: Reply, operation: string, role: Role | null,
  work: (db: PoolClient, user: User, requestId: string) => Promise<Result>, exclusive = false,
) {
  return business(request, reply, operation, (db, user, requestId) => {
    requireInput(role === null || user.role === role, 403, 'ROLE');
    noQuery(request);
    return work(db, user, requestId);
  }, { identity: true, exclusive });
}

async function requireCatalog(db: PoolClient) {
  // Serialize with catalog.sql and catalog_rollback.sql, including checks against an older schema.
  await db.query('LOCK TABLE equipment IN ACCESS SHARE MODE');
  const { rows: [catalog] } = await db.query("SELECT to_regclass('public.equipment_qr') IS NOT NULL AS installed");
  requireInput(catalog.installed, 404, 'NOT_FOUND');
}

@Controller('v2')
class IdentityController {
  @Post('offline-key')
  offlineKey(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'offline_key', 'OPERATOR', async (db, user) => {
      requireInput(offlineInstalled, 404, 'NOT_FOUND');
      requireInput(Object.keys(await readJson(request)).length === 0);
      await db.query(`INSERT INTO offline_owner(site,member,owner_id,material)
        VALUES ($1,$2,$3,$4) ON CONFLICT (site,member) DO NOTHING`,
        [user.site,user.member,id(),randomBytes(32)]);
      await ensureSessionCurrent(db,user);
      const { rows: [record] } = await db.query(
        'SELECT owner_id AS owner, material FROM offline_owner WHERE site=$1 AND member=$2',
        [user.site,user.member]);
      return { status: 200, body: { owner: record.owner, key: record.material.toString('base64') } };
    });
  }

  @Get('batch')
  batch(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'batch', 'MANAGER', async (db, user) => {
      requireInput(batchInstalled, 404, 'NOT_FOUND');
      return { status: 200, body: await batchOverview(db, user) };
    });
  }

  @Post('batch')
  changeBatch(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'batch_write', 'MANAGER', async (db, user) => {
      requireInput(batchInstalled, 404, 'NOT_FOUND');
      const data = await readJson(request, 65536);
      if (data.action === 'PREVIEW') return writeBatch(db, user, data, undefined);
      const key = request.headers['idempotency-key'];
      requireInput(identifier(key));
      await lockRequest(db, user, 'batch', key);
      return writeBatch(db, user, data, key);
    });
  }

  @Get('cycle')
  cycle(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'cycle', 'MANAGER', async (db, user) => {
      requireInput(cycleInstalled, 404, 'NOT_FOUND');
      return { status: 200, body: await cycleOverview(db, user) };
    });
  }

  @Post('cycle')
  changeCycle(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'cycle_write', 'MANAGER', async (db, user) => {
      requireInput(cycleInstalled, 404, 'NOT_FOUND');
      const key = request.headers['idempotency-key'];
      requireInput(identifier(key));
      const data = parseCycleRequest(await readJson(request));
      await lockRequest(db, user, 'cycle', key);
      return writeCycle(db, user, data, key);
    });
  }

  @Get('plan')
  plan(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'plan', 'MANAGER', async (db, user) => {
      requireInput(planInstalled, 404, 'NOT_FOUND');
      return { status: 200, body: await planOverview(db, user) };
    });
  }

  @Post('plan')
  changePlan(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'plan_write', 'MANAGER', async (db, user, requestId) => {
      requireInput(planInstalled, 404, 'NOT_FOUND');
      const key = request.headers['idempotency-key'];
      requireInput(identifier(key));
      const data = parsePlanRequest(await readJson(request));
      await lockRequest(db, user, 'plan', key);
      return writePlan(db, user, data, key, async (equipmentId, description, timestamp) => {
        const repair = await createRepair(db, user, { equipmentId, description }, timestamp, requestId);
        await recordRepairEvent(db, user, repair, 'report', timestamp, requestId);
        return repair.id;
      }, cycleInstalled);
    });
  }

  @Get('workshop')
  workshop(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return business(request, reply, 'workshop', async (db, user) => {
      requireInput(user.role === 'MANAGER' || user.role === 'TECH', 403, 'ROLE');
      noQuery(request);
      await requireCatalog(db);
      return { status: 200, body: await workshopOverview(db, user, journalInstalled) };
    }, { identity: true });
  }

  @Post('journal')
  journal(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'journal', 'TECH', async (db, user) => {
      requireInput(journalInstalled, 404, 'NOT_FOUND');
      const key = request.headers['idempotency-key'];
      requireInput(identifier(key));
      const data = await readJson(request);
      fields(data, 'repairId', 'text');
      const { repairId, text } = data;
      requireInput(identifier(repairId) && note(text));
      await lockRequest(db, user, 'journal', key);
      return appendRepairNote(db, user, repairId, text, key);
    });
  }

  @Get('life')
  life(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request,reply,'life','MANAGER',async (db,user)=>{
      requireInput(lifeInstalled,404,'NOT_FOUND');
      return overview(db,user);
    });
  }

  @Post('life/:action')
  modify(@Param('action') action:string,@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request,reply,'life_write','MANAGER',async (db,user)=>{
      requireInput(lifeInstalled && ['assign','propose','decide'].includes(action),404,'NOT_FOUND');
      const body=await readJson(request);
      return action==='decide' ? decide(db,user,body) : change(db,user,body,action==='assign');
    });
  }

  @Post('login')
  signIn(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return execute(reply, 'login', async () => {
      requireInput(sessionMode === 'identity', 401, 'SESSION');
      noQuery(request);
      const data = await readJson(request);
      fields(data, 'site', 'username', 'password');
      requireInput(identifier(data.site) && identifier(data.username) && validPassword(data.password));
      const { site, username, password } = data;
      return { status: 200, body: await transact((db) => login(db, site, username, password)) };
    });
  }

  @Get('session')
  session(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'identity_session', null, async (_db, user) => {
      if (offlineInstalled && user.role === 'OPERATOR') reply.setHeader('X-Operator-Queue', '1');
      return { status: 200, body: sessionView(user) };
    });
  }

  @Post('logout')
  signOut(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return this.revokeOwn(request, reply, false);
  }

  @Post('logout-all')
  signOutAll(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return this.revokeOwn(request, reply, true);
  }

  private revokeOwn(request: IncomingMessage, reply: Reply, all: boolean) {
    return identityBusiness(request, reply, all ? 'logout_all' : 'logout', null, async (db, user) => {
      fields(await readJson(request));
      await ensureSessionCurrent(db, user);
      for (const session of await logout(db, user, all)) cursors.delete(session.token_hash);
      return ok;
    }, true);
  }

  @Get('accounts')
  accounts(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'accounts', 'ACCOUNT_ADMIN', async (db, user) => {
      return { status: 200, body: { items: await listAccounts(db, user) } };
    });
  }

  @Post('accounts')
  create(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'account_create', 'ACCOUNT_ADMIN', async (db, user, requestId) => {
      const data = await readJson(request);
      fields(data, 'employee', 'username', 'password');
      requireInput(identifier(data.employee) && identifier(data.username) && validPassword(data.password));
      const member = await createAccount(db, user, requestId, data.employee, data.username, data.password);
      return { status: 201, body: { member } };
    });
  }

  @Post('accounts/:id/rename')
  rename(@Param('id') member: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'account_rename', 'ACCOUNT_ADMIN', async (db, user, requestId) => {
      const data = await readJson(request);
      fields(data, 'username');
      requireInput(identifier(member) && identifier(data.username));
      await changeAccount(db, user, requestId, member, data.username);
      return ok;
    });
  }

  @Post('accounts/:id/lock')
  lock(@Param('id') member: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'account_lock', 'ACCOUNT_ADMIN', async (db, user, requestId) => {
      fields(await readJson(request));
      requireInput(identifier(member));
      for (const session of await changeAccount(db, user, requestId, member, null)) cursors.delete(session.token_hash);
      return ok;
    });
  }

  @Get('grants')
  grants(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'grants', 'MANAGER', async (db, user) => {
      return { status: 200, body: { items: await listGrants(db, user) } };
    });
  }

  @Post('grants')
  grant(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'grant_create', 'MANAGER', async (db, user, requestId) => {
      const data = await readJson(request);
      fields(data, 'member', 'equipment', 'startMs', 'endMs', 'reason');
      const { member, equipment, startMs, endMs, reason } = data;
      requireInput(identifier(member) && identifier(equipment) && note(reason)
        && validTimestamp(startMs) && validTimestamp(endMs) && endMs > startMs);
      const grant = await createGrant(db, user, requestId, member, equipment, startMs, endMs, reason.trim());
      return { status: 201, body: { id: grant } };
    });
  }

  @Post('grants/:id/revoke')
  revoke(@Param('id') grant: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'grant_revoke', 'MANAGER', async (db, user, requestId) => {
      fields(await readJson(request));
      requireInput(identifier(grant));
      await revokeGrant(db, user, requestId, grant);
      return ok;
    });
  }

  @Post('qr')
  issueQr(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'qr_issue', 'MANAGER', async (db, user) => {
      const data = await readJson(request);
      fields(data, 'equipment');
      requireInput(identifier(data.equipment));
      await requireCatalog(db);
      await equipmentAccess(db, user, data.equipment, true, now());
      await ensureSessionCurrent(db, user);
      await db.query(`INSERT INTO equipment_qr(site, equipment, token) VALUES ($1, $2, $3)
        ON CONFLICT (site, equipment) DO NOTHING`, [user.site, data.equipment, randomBytes(16).toString('hex')]);
      const { rows: [label] } = await db.query<{ token: string }>(
        'SELECT token FROM equipment_qr WHERE site = $1 AND equipment = $2', [user.site, data.equipment],
      );
      return { status: 200, body: { code: `V2:${label.token}` } };
    });
  }

  @Post('lookup')
  lookup(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'qr_lookup', null, async (db, user) => {
      operational(user);
      const data = await readJson(request);
      fields(data, 'code');
      requireInput(typeof data.code === 'string' && data.code.length === 35 && /^V2:[0-9a-f]{32}$/.test(data.code));
      await requireCatalog(db);
      const { rows: [equipment] } = await db.query(`SELECT e.id, e.code, e.lifecycle
        FROM equipment_qr q JOIN equipment e ON (e.site, e.id) = (q.site, q.equipment)
          WHERE q.token = $1 AND e.site = $2 AND (e.lifecycle = 'ACTIVE'
            ${lifeInstalled ? "OR (e.lifecycle='RETIRED' AND $3='MANAGER')" : ''})
          AND ${equipmentVisibility('$3', '$4', '$5', true)}
        FOR SHARE OF e`, [data.code.slice(3), user.site, user.role, user.member, now()]);
      await ensureSessionCurrent(db, user);
      requireInput(equipment, 404, 'NOT_FOUND');
      return { status: 200, body: equipment };
    });
  }

  @Post('import/preview')
  preview(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'import_preview', 'MANAGER', async (db, user) => {
      requireInput(importInstalled, 404, 'NOT_FOUND');
      let data: Body;
      try {
        data = await readJson(request, IMPORT_BODY_LIMIT);
      } catch (error) {
        if (error instanceof Rejected && error.status === 400) {
          return { status: 400, body: { code: 'IMPORT_INVALID', errors: ['Dữ liệu xem trước không hợp lệ'] } };
        }
        throw error;
      }
      return previewImport(db, user, data);
    });
  }

  @Post('import/confirm')
  confirm(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'import_confirm', 'MANAGER', async (db, user) => {
      requireInput(importInstalled, 404, 'NOT_FOUND');
      const data = await readJson(request, IMPORT_BODY_LIMIT);
      fields(data, 'previewId', 'tables');
      requireInput(typeof data.previewId === 'string' && data.previewId.length === 32 && /^[a-f0-9]{32}$/.test(data.previewId));
      return confirmImport(db, user, data.previewId, data.tables);
    });
  }

  @Get('import/status')
  status(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'import_status', 'MANAGER', async (db, user) => {
      requireInput(importInstalled, 404, 'NOT_FOUND');
      return importStatus(db, user);
    });
  }
}

@Controller()
class LocalController {
  @Get('health/live')
  live() { return { status: 'live' }; }

  @Get('health/ready')
  async readiness(@Res() reply: Reply) {
    const healthy = await ready();
    reply.status(healthy ? 200 : 503).json({ status: healthy ? 'ready' : 'unready' });
  }

  @Get('v1/session')
  session(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return business(request, reply, 'session', async (_db, user) => {
      operational(user);
      noQuery(request);
      return { status: 200, body: sessionView(user) };
    });
  }

  @Get('v1/equipment')
  equipment(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return business(request, reply, 'equipment', async (db, user) => {
      operational(user);
      const paging = paginate(request, user, 'equipment');
      const values = [user.site, user.role, user.member, paging.cursor?.value ?? null, paging.cursor?.id ?? null, paging.limit + 1];
      if (sessionMode === 'identity') values.push(now());
      const { rows } = await db.query<{ id: string; code: string; lifecycle: string }>(`
        -- The original list contract allows 80 characters. Preserve the full label in v2 and QR.
        SELECT e.id, e.code, e.lifecycle FROM equipment e WHERE e.site = $1
          ${lifeInstalled ? "AND e.lifecycle='ACTIVE'" : ''}
          AND ${equipmentVisibility('$2', '$3', '$7')}
          AND ($4::text IS NULL OR (e.code, e.id) > ($4, $5::text))
        ORDER BY e.code, e.id LIMIT $6`,
      values);
      const result = page(rows, paging, row => row.code);
      // Save the original sort key in the cursor before projecting the legacy label.
      const items = result.items.map(row => [...row.code].length > 80 ? { ...row, code: row.id } : row);
      return { status: 200, body: { ...result, items } };
    });
  }

  @Get('v1/equipment/:id/repairs')
  history(@Param('id') equipment: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return business(request, reply, 'history', async (db, user) => {
      operational(user);
      requireInput(identifier(equipment));
      await equipmentAccess(db, user, equipment, false, now());
      const paging = paginate(request, user, `history:${equipment}`);
      const { rows } = await db.query<Repair & { opened_ms: string }>(`
        SELECT id, state, version, opened_ms FROM repair WHERE site = $1 AND equipment = $2
          AND ($3::text = 'MANAGER' OR ($3 = 'OPERATOR' AND reporter = $4) OR ($3 = 'TECH' AND assignee = $4))
          AND ($5::bigint IS NULL OR opened_ms < $5 OR (opened_ms = $5 AND id > $6::text))
        ORDER BY opened_ms DESC, id LIMIT $7`,
      [user.site, equipment, user.role, user.member, paging.cursor?.value ?? null, paging.cursor?.id ?? null, paging.limit + 1]);
      const result = page(rows, paging, (row) => row.opened_ms);
      return { status: 200, body: { ...result, items: result.items.map(({ id, state, version }) => ({ id, state, version })) } };
    });
  }

  @Get('v1/reports/summary')
  summary(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return business(request, reply, 'summary', async (db, user) => {
      requireInput(user.role === 'MANAGER', 403, 'ROLE');
      noQuery(request);
      const { rows: [summary] } = await db.query(`SELECT
        count(*) FILTER (WHERE state <> 'CLOSED')::integer AS open,
        count(*) FILTER (WHERE state = 'CLOSED')::integer AS closed FROM repair WHERE site = $1`, [user.site]);
      return { status: 200, body: summary };
    });
  }

  @Post('v1/photos')
  stage(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return business(request, reply, 'photo', (db, user) => photoUpload(db, user, request));
  }

  @Post('v1/repairs')
  report(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return business(request, reply, 'report', (db, user, requestId) => repairWrite(db, user, requestId, request, 'report'));
  }

  @Post('v1/repairs/:id/assign')
  assign(@Param('id') repairId: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return business(request, reply, 'assign', (db, user, requestId) => repairWrite(db, user, requestId, request, 'assign', repairId));
  }

  @Post('v1/repairs/:id/close')
  close(@Param('id') repairId: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return business(request, reply, 'close', (db, user, requestId) => repairWrite(db, user, requestId, request, 'close', repairId));
  }
}

@Module({ controllers: [LocalController, IdentityController] })
class LocalModule {}

export async function start() {
  if (sessionMode === 'identity') {
    await initializeAccounts();
    const { rows: [schema] } = await pool.query(
      `SELECT to_regclass('public.catalog_import_state') IS NOT NULL AS installed,
        to_regclass('public.life_period') IS NOT NULL AS life,
        to_regclass('public.repair_note') IS NOT NULL AS journal,
        to_regclass('public.repair_plan') IS NOT NULL AS plan,
        to_regclass('public.maintenance_cycle') IS NOT NULL AS cycle,
        to_regclass('public.maintenance_template') IS NOT NULL AS batch,
        to_regclass('public.offline_owner') IS NOT NULL AS offline`,
    );
    importInstalled = schema.installed;
    lifeInstalled = schema.life;
    journalInstalled = schema.journal;
    planInstalled = schema.plan;
    cycleInstalled = schema.cycle;
    batchInstalled = schema.batch;
    offlineInstalled = schema.offline;
  }
  const app = await NestFactory.create<NestExpressApplication>(LocalModule, { bodyParser: false, logger: false, abortOnError: false });
  app.disable('x-powered-by');
  app.useStaticAssets(webRoot, { dotfiles: 'deny' });
  await app.listen(port, '127.0.0.1');
  return app;
}
