import 'reflect-metadata';
import { Controller, Get, Module, Param, Post, Req, Res } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { MIMEType } from 'node:util';
import { crc32, inflateSync } from 'node:zlib';
import type { PoolClient } from 'pg';
import { describeError } from './diagnostics';
import { limitRequestTime, readBytes, readJson } from './intake';
import type { Body } from './intake';
import { files, log, matches, now, pool, port, ready, sessionMode, webRoot } from './runtime';
import { cleanJpeg } from './jpeg';
import { ownRepairs, readRepairPhoto } from './operator';
import { hash, id, identifier, note, Rejected, requireInput, transact } from './http';
import type { BusinessRole, Download, Result, Role, User } from './http';
import {
  changeAccount, createAccount, createGrant, ensureSessionCurrent, grantOverview, identityUser, initializeAccounts,
  listAccounts, login, logout, revokeGrant, validNewPassword, validPassword,
} from './identity';
import { admitPasswordWork, loginName, loginThrottle, newSecret, sourceOf } from './passwords';
import { resetPassword, unlockAccount } from './recovery';
import { parseReassignment, reassignRepair } from './reassign';
import { lockRequest, priorRequest } from './requests';
import { approveEmployee, code as normalizeCode, confirmImport, importStatus, previewImport } from './catalog-import';
import { change, decide, overview } from './life';
import { workshopOverview } from './workshop';
import { managerOverview } from './overview';
import { appendRepairNote } from './journal';
import { parsePlanRequest, planOverview, writePlan } from './plan';
import { buildReport, parseReport, readReport, reportVehicles } from './report';
import { completeLinkedCycle, cycleOverview, parseCycleRequest, writeCycle } from './cycle';
import { batchOverview, writeBatch } from './batch';
import { BODY_LIMIT, checklistVehicles, formId, managerForm, parsePublish, parseSubmission, publishForm, submissionList,
  submissionView, submitChecklist, vehicleForm } from './checklist';
import { decideInBook, issuesView, parseDecision, periodsView } from './checklist-book';
import type { Action } from './checklist-book';

const DAY_MS = 86_400_000;
const PNG_LIMIT = 64 * 1024;
const PNG_PIXELS_LIMIT = 256 * 1024;
const JPEG_LIMIT = 2 * 1024 * 1024;
// Room for the multipart headers around the file.
const PHOTO_ENVELOPE = 4 * 1024;
const UNATTACHED_LIMIT = 50;
// The largest allowed JSON workbook can contain 2,600 cells using escaped Unicode.
const IMPORT_BODY_LIMIT = 7 * 1024 * 1024;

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
let reassignInstalled = false;
let recoveryInstalled = false;
let carryInstalled = false;
let inputInstalled = false;
let checklistInstalled = false;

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

async function readUpload(request: IncomingMessage, mime: string, limit: number) {
  const type = parseMime(request.headers['content-type'] ?? '');
  requireInput(type?.essence === 'multipart/form-data', 415, 'TYPE');
  const boundary = type.params.get('boundary');
  requireInput(boundary && boundary.length <= 70 && !/[^A-Za-z0-9_.-]/.test(boundary));
  const delimiter = `--${boundary}`;
  const start = Buffer.from(`${delimiter}\r\n`);
  const end = Buffer.from(`\r\n${delimiter}--`);
  const body = await readBytes(request, limit + PHOTO_ENVELOPE);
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
  requireInput(parseMime(headers.get('content-type') ?? '')?.essence === mime, 415, 'TYPE');
  const photo = part.subarray(headersEnd + 4);
  requireInput(photo.length > 0);
  requireInput(photo.length <= limit, 413, 'SIZE');
  return photo;
}

function idempotencyKey(request: IncomingMessage) {
  const key = request.headers['idempotency-key'];
  requireInput(identifier(key));
  return key;
}

async function execute(reply: Reply, operation: string, work: (requestId: string) => Promise<Result | Download>) {
  const requestId = randomUUID();
  const start = performance.now();
  let status: number;
  let body: object = {};
  let file: Download | undefined;
  reply.setHeader('X-Request-Id', requestId);
  reply.setHeader('Cache-Control', 'no-store');
  try {
    const result = await work(requestId);
    status = result.status;
    if ('bytes' in result) file = result;
    else body = result.body;
  } catch (error) {
    const rejection = error instanceof Rejected ? error : new Rejected(500, 'INTERNAL');
    if (rejection.status >= 500) log({ event: 'error', operation, requestId, ...describeError(error) });
    status = rejection.status;
    body = { code: rejection.code, message: rejection.code, requestId };
    if (rejection.retryAfter !== undefined) {
      reply.setHeader('Retry-After', String(rejection.retryAfter));
      body = { ...body, retryAfter: rejection.retryAfter };
    }
  }
  log({ event: 'http', operation, status, requestId, durationMs: Math.round(performance.now() - start) });
  if (!file) return reply.status(status).json(body);
  reply.statusCode = status;
  reply.setHeader('Content-Type', file.type);
  reply.setHeader('X-Content-Type-Options', 'nosniff');
  reply.end(file.bytes);
}

async function entered(db: PoolClient, request: IncomingMessage, identity?: boolean, exclusive?: boolean) {
  requireInput(!identity || sessionMode === 'identity', 401, 'SESSION');
  return authenticated(db, request, exclusive);
}

async function business(
  request: IncomingMessage, reply: Reply, operation: string,
  work: (db: PoolClient, user: User, requestId: string) => Promise<Result | Download>,
  options: { identity?: boolean } = {},
) {
  await execute(reply, operation, (requestId) => transact(async (db) =>
    work(db, await entered(db, request, options.identity), requestId)));
}

// For routes with a body. admit() holds every check made before the body is read and returns its reader.
// The first transaction ends before reading, so a slow upload holds no pooled connection or lock.
// The write transaction authenticates again: a lock or sign-out made during the upload still applies.
async function submission<T>(
  request: IncomingMessage, reply: Reply, operation: string,
  admit: (user: User) => () => Promise<T>,
  work: (db: PoolClient, user: User, input: T, requestId: string) => Promise<Result>,
  options: { identity?: boolean; exclusive?: boolean } = {},
) {
  await execute(reply, operation, async (requestId) => {
    const read = await transact(async (db) => admit(await entered(db, request, options.identity)));
    const input = await read();
    return transact(async (db) => {
      const user = await entered(db, request, options.identity, options.exclusive);
      admit(user);
      return work(db, user, input, requestId);
    });
  });
}

// What arrived and what gets stored differ for JPEG: retries are matched on the first, the file on the second.
type Upload = { key: string; received: Buffer; stored: Buffer; extension: 'png' | 'jpg' };

function admitPhoto(request: IncomingMessage, user: User) {
  requireInput(user.role === 'OPERATOR', 403, 'ROLE');
  noQuery(request);
  const key = idempotencyKey(request);
  return async (): Promise<Upload> => {
    const contents = await readUpload(request, 'image/png', PNG_LIMIT);
    checkPng(contents);
    return { key, received: contents, stored: contents, extension: 'png' };
  };
}

function admitJpeg(request: IncomingMessage, user: User) {
  requireInput(inputInstalled, 404, 'NOT_FOUND');
  requireInput(user.role === 'OPERATOR', 403, 'ROLE');
  noQuery(request);
  const key = idempotencyKey(request);
  return async (): Promise<Upload> => {
    const received = await readUpload(request, 'image/jpeg', JPEG_LIMIT);
    return { key, received, stored: cleanJpeg(received), extension: 'jpg' };
  };
}

async function limitUnattached(db: PoolClient, user: User, timestamp: number) {
  // Uploads with different keys must not all pass the count at once.
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`${user.site}:${user.member}:unattached`]);
  const { rows: [{ total }] } = await db.query<{ total: number }>(`SELECT count(*)::integer AS total FROM photo
    WHERE site = $1 AND owner = $2 AND repair_id IS NULL AND retry_until_ms > $3`, [user.site, user.member, timestamp]);
  requireInput(total < UNATTACHED_LIMIT, 429, 'PHOTO_LIMIT');
}

async function photoUpload(db: PoolClient, user: User, { key, received, stored, extension }: Upload): Promise<Result> {
  const fingerprint = hash(received);
  await lockRequest(db, user, 'photo', key);
  if (sessionMode === 'identity') await ensureSessionCurrent(db, user);
  const timestamp = now();
  const prior = await priorRequest(db, user, 'photo', key, fingerprint, timestamp);
  if (prior) {
    const { rows: [photo] } = await db.query<{ digest: string }>(
      'SELECT digest FROM photo WHERE site = $1 AND id = $2', [user.site, prior.photo_id]);
    requireInput(prior.photo_id && photo && await matches(prior.photo_id, photo.digest), 409, 'PHOTO_UNAVAILABLE');
    return { status: 200, body: prior.response };
  }

  if (extension === 'jpg') await limitUnattached(db, user, timestamp);
  const photoId = id();
  const result = { id: photoId };
  // Write the immutable file first. An interruption can leave an unreferenced file for reconciliation.
  await writeFile(join(files, `${photoId}.${extension}`), stored, { flag: 'wx', flush: true });
  await db.query(`INSERT INTO photo(site, id, owner, digest, retry_until_ms) VALUES ($1, $2, $3, $4, $5)`,
    [user.site, photoId, user.member, hash(stored), timestamp + DAY_MS]);
  await db.query(`INSERT INTO request_result(site, actor, operation, request_key, fingerprint, photo_id, response, retry_until_ms)
    VALUES ($1, $2, 'photo', $3, $4, $5, $6, $7)`,
    [user.site, user.member, key, fingerprint, photoId, result, timestamp + DAY_MS]);
  return { status: 201, body: result };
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

type RepairAction = 'report' | 'assign' | 'close';

function admitRepair(request: IncomingMessage, user: User, action: RepairAction) {
  const role = { report: 'OPERATOR', assign: 'MANAGER', close: 'TECH' }[action];
  requireInput(user.role === role, 403, 'ROLE');
  noQuery(request);
  const key = idempotencyKey(request);
  return async () => ({ key, data: await readJson(request) });
}

async function repairWrite(
  db: PoolClient, user: User, requestId: string, action: RepairAction, key: string, data: Body, repairId?: string,
): Promise<Result> {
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

function requireRole(request: IncomingMessage, user: User, role: Role | null) {
  requireInput(role === null || user.role === role, 403, 'ROLE');
  noQuery(request);
}

async function identityBusiness(
  request: IncomingMessage, reply: Reply, operation: string, role: Role | null,
  work: (db: PoolClient, user: User, requestId: string) => Promise<Result | Download>,
) {
  return business(request, reply, operation, (db, user, requestId) => {
    requireRole(request, user, role);
    return work(db, user, requestId);
  }, { identity: true });
}

async function identitySubmission<T>(
  request: IncomingMessage, reply: Reply, operation: string, role: Role | null,
  admit: (user: User) => () => Promise<T>,
  work: (db: PoolClient, user: User, input: T, requestId: string) => Promise<Result>,
  exclusive = false,
) {
  return submission(request, reply, operation, (user) => {
    requireRole(request, user, role);
    return admit(user);
  }, work, { identity: true, exclusive });
}

async function requireCatalog(db: PoolClient) {
  // Serialize with catalog.sql and catalog_rollback.sql, including checks against an older schema.
  await db.query('LOCK TABLE equipment IN ACCESS SHARE MODE');
  const { rows: [catalog] } = await db.query("SELECT to_regclass('public.equipment_qr') IS NOT NULL AS installed");
  requireInput(catalog.installed, 404, 'NOT_FOUND');
}

// Later imports may refer to what the site already has, once stage 2 is installed.
function references() {
  return inputInstalled ? { life: lifeInstalled } : undefined;
}

@Controller('v2')
class IdentityController {
  @Post('photos')
  stageJpeg(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return submission(request, reply, 'photo_jpeg', (user) => admitJpeg(request, user), photoUpload, { identity: true });
  }

  @Get('photos/:id')
  photo(@Param('id') photoId: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'photo_read', null, async (db, user) => {
      requireInput(inputInstalled, 404, 'NOT_FOUND');
      return readRepairPhoto(db, user, photoId);
    });
  }

  @Get('my-repairs')
  myRepairs(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return business(request, reply, 'my_repairs', async (db, user) => {
      requireInput(inputInstalled, 404, 'NOT_FOUND');
      requireInput(user.role === 'OPERATOR', 403, 'ROLE');
      const paging = paginate(request, user, 'my-repairs');
      const rows = await ownRepairs(db, user, paging.cursor, paging.limit + 1);
      return { status: 200, body: page(rows, paging, (row) => String(row.openedMs)) };
    }, { identity: true });
  }

  @Post('employees/approve')
  approve(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identitySubmission(request, reply, 'employee_approve', 'ACCOUNT_ADMIN', (admin) => {
      requireInput(inputInstalled, 404, 'NOT_FOUND');
      return async () => {
        const data = await readJson(request);
        fields(data, 'code', 'role');
        const { role } = data;
        requireInput(typeof data.code === 'string' && (role === 'OPERATOR' || role === 'TECH'));
        const code = normalizeCode(data.code);
        // The member id made at import must also pass the account routes.
        requireInput(identifier(code) && identifier(`${admin.site}-${code}`));
        return { code, role };
      };
    }, async (db, user, { code, role }, requestId) => approveEmployee(db, user, requestId, code, role));
  }

  @Post('offline-key')
  offlineKey(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identitySubmission(request, reply, 'offline_key', 'OPERATOR', () => {
      requireInput(offlineInstalled, 404, 'NOT_FOUND');
      return async () => requireInput(Object.keys(await readJson(request)).length === 0);
    }, async (db, user) => {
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

  @Get('overview')
  figures(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'overview', 'MANAGER', async (db, user) => ({
      status: 200,
      body: await managerOverview(db, user,
        { plan: planInstalled, cycle: cycleInstalled, life: lifeInstalled, checklist: checklistInstalled }),
    }));
  }

  // X01. Two short transactions with the calculation between them, so a long report holds no lock on the account:
  // signing out or locking it does not wait, and the second one then refuses the answer.
  @Get('report')
  report(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return execute(reply, 'report', async () => {
      const installed = { catalog: importInstalled, cycle: cycleInstalled, checklist: checklistInstalled };
      const signedIn = async (db: PoolClient) => {
        const user = await entered(db, request, true);
        requireInput(user.role === 'MANAGER', 403, 'ROLE');
        return user;
      };
      let answer: Result;
      try {
        const read = await transact(async (db) => {
          const user = await signedIn(db);
          const asked = parseReport(query(request));
          return { user, asked, found: await readReport(db, user, asked, installed) };
        });
        answer = { status: 200, body: await buildReport(read.user, read.asked, read.found, installed,
          () => request.socket.destroyed) };
      } catch (error) {
        const limit = reportLimit(error);
        if (!limit) throw error;
        answer = { status: 422, body: { code: limit, message: limit } };
      }
      return transact(async (db) => {
        const user = await signedIn(db);
        // Over a limit there are no figures, only the vehicles, so that one of them can be chosen.
        return answer.status === 200 ? answer
          : { status: answer.status, body: { ...answer.body, vehicles: await reportVehicles(db, user.site, installed.catalog) } };
      });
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
    return identitySubmission(request, reply, 'batch_write', 'MANAGER', () => {
      requireInput(batchInstalled, 404, 'NOT_FOUND');
      return () => readJson(request, 65536);
    }, async (db, user, data) => {
      if (data.action === 'PREVIEW') return writeBatch(db, user, data, undefined);
      const key = idempotencyKey(request);
      await lockRequest(db, user, 'batch', key);
      return writeBatch(db, user, data, key);
    });
  }

  @Get('cycle')
  cycle(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'cycle', 'MANAGER', async (db, user) => {
      requireInput(cycleInstalled, 404, 'NOT_FOUND');
      return { status: 200, body: await cycleOverview(db, user, carryInstalled, checklistInstalled) };
    });
  }

  @Post('cycle')
  changeCycle(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identitySubmission(request, reply, 'cycle_write', 'MANAGER', () => {
      requireInput(cycleInstalled, 404, 'NOT_FOUND');
      const key = idempotencyKey(request);
      return async () => ({ key, data: parseCycleRequest(await readJson(request)) });
    }, async (db, user, { key, data }) => {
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
    return identitySubmission(request, reply, 'plan_write', 'MANAGER', () => {
      requireInput(planInstalled, 404, 'NOT_FOUND');
      const key = idempotencyKey(request);
      return async () => ({ key, data: parsePlanRequest(await readJson(request)) });
    }, async (db, user, { key, data }, requestId) => {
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
      return { status: 200, body: await workshopOverview(db, user, journalInstalled, reassignInstalled, inputInstalled) };
    }, { identity: true });
  }

  @Post('journal')
  journal(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identitySubmission(request, reply, 'journal', 'TECH', () => {
      requireInput(journalInstalled, 404, 'NOT_FOUND');
      const key = idempotencyKey(request);
      return async () => {
        const data = await readJson(request);
        fields(data, 'repairId', 'text');
        const { repairId, text } = data;
        requireInput(identifier(repairId) && note(text));
        return { key, repairId, text };
      };
    }, async (db, user, { key, repairId, text }) => {
      await lockRequest(db, user, 'journal', key);
      return appendRepairNote(db, user, repairId, text, key);
    });
  }

  @Post('repairs/:id/reassign')
  reassign(@Param('id') repairId: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return identitySubmission(request, reply, 'reassign', 'MANAGER', () => {
      requireInput(reassignInstalled, 404, 'NOT_FOUND');
      const key = idempotencyKey(request);
      return async () => ({ key, data: parseReassignment(await readJson(request)) });
    }, async (db, user, { key, data }, requestId) => {
      requireInput(identifier(repairId), 404, 'NOT_FOUND');
      return reassignRepair(db, user, repairId, data, key, requestId);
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
    return identitySubmission(request, reply, 'life_write', 'MANAGER', () => {
      requireInput(lifeInstalled && ['assign','propose','decide'].includes(action),404,'NOT_FOUND');
      return () => readJson(request);
    }, async (db, user, body) => action==='decide'
      ? decide(db,user,body,carryInstalled) : change(db,user,body,action==='assign'));
  }

  @Post('login')
  signIn(@Req() request: IncomingMessage, @Res() reply: Reply) {
    // The address of the connection, taken before the body is read. Headers are never used.
    const source = sourceOf(request.socket.remoteAddress);
    return execute(reply, 'login', async () => {
      requireInput(sessionMode === 'identity', 401, 'SESSION');
      noQuery(request);
      const data = await readJson(request);
      fields(data, 'site', 'username', 'password');
      requireInput(identifier(data.site) && identifier(data.username) && validPassword(data.password));
      const { site, username, password } = data;
      return { status: 200, body: await login(site, username, password, source) };
    });
  }

  @Get('session')
  session(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'identity_session', null, async (_db, user) => {
      if (offlineInstalled && user.role === 'OPERATOR') reply.setHeader('X-Operator-Queue', '1');
      if (inputInstalled) reply.setHeader('X-Real-Input', '1');
      if (checklistInstalled && (user.role === 'OPERATOR' || user.role === 'MANAGER')) reply.setHeader('X-Checklist', '1');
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
    return identitySubmission(request, reply, all ? 'logout_all' : 'logout', null,
      () => async () => fields(await readJson(request)),
      async (db, user) => {
        await ensureSessionCurrent(db, user);
        for (const session of await logout(db, user, all)) cursors.delete(session.token_hash);
        return ok;
      }, true);
  }

  @Get('accounts')
  accounts(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'accounts', 'ACCOUNT_ADMIN', async (db, user) => {
      const items = await listAccounts(db, user);
      return { status: 200, body: { items, ...(recoveryInstalled && { recovery: true }), ...(inputInstalled && { approve: true }) } };
    });
  }

  @Post('accounts')
  create(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identitySubmission(request, reply, 'account_create', 'ACCOUNT_ADMIN', () => async () => {
      const data = await readJson(request);
      fields(data, 'employee', 'username', 'password');
      const { employee, username, password } = data;
      requireInput(identifier(employee) && identifier(username) && validNewPassword(password));
      // The administrator is already authenticated. Hashing happens outside both transactions.
      return { employee, username, secret: await admitPasswordWork(() => newSecret(password)) };
    }, async (db, user, { employee, username, secret }, requestId) => {
      const member = await createAccount(db, user, requestId, employee, username, secret);
      return { status: 201, body: { member } };
    });
  }

  @Post('accounts/:id/rename')
  rename(@Param('id') member: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return identitySubmission(request, reply, 'account_rename', 'ACCOUNT_ADMIN', () => async () => {
      const data = await readJson(request);
      fields(data, 'username');
      requireInput(identifier(member) && identifier(data.username));
      return data.username;
    }, async (db, user, username, requestId) => {
      await changeAccount(db, user, requestId, member, username);
      return ok;
    });
  }

  @Post('accounts/:id/lock')
  lock(@Param('id') member: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return identitySubmission(request, reply, 'account_lock', 'ACCOUNT_ADMIN', () => async () => {
      fields(await readJson(request));
      requireInput(identifier(member));
    }, async (db, user, _input, requestId) => {
      for (const session of await changeAccount(db, user, requestId, member, null)) cursors.delete(session.token_hash);
      return ok;
    });
  }

  @Post('accounts/:id/unlock')
  async unlock(@Param('id') member: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    let name: string | undefined;
    await identitySubmission(request, reply, 'account_unlock', 'ACCOUNT_ADMIN', () => {
      requireInput(recoveryInstalled, 404, 'NOT_FOUND');
      return async () => {
        fields(await readJson(request));
        requireInput(identifier(member));
      };
    }, async (db, user, _input, requestId) => {
      const result = await unlockAccount(db, user, requestId, member);
      for (const session of result.revoked) cursors.delete(session.token_hash);
      name = loginName(user.site, result.username);
      return ok;
    });
    if (name && reply.statusCode === 200) loginThrottle.clear(name);
  }

  @Post('accounts/:id/password')
  async password(@Param('id') member: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    let name: string | undefined;
    await identitySubmission(request, reply, 'account_password', 'ACCOUNT_ADMIN', () => {
      requireInput(recoveryInstalled, 404, 'NOT_FOUND');
      return async () => {
        const data = await readJson(request);
        fields(data, 'password');
        const { password } = data;
        requireInput(identifier(member) && validNewPassword(password));
        return admitPasswordWork(() => newSecret(password));
      };
    }, async (db, user, secret, requestId) => {
      const result = await resetPassword(db, user, requestId, member, secret);
      for (const session of result.revoked) cursors.delete(session.token_hash);
      name = loginName(user.site, result.username);
      return ok;
    });
    if (name && reply.statusCode === 200) loginThrottle.clear(name);
  }

  @Get('grants')
  grants(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identityBusiness(request, reply, 'grants', 'MANAGER', async (db, user) => {
      return { status: 200, body: await grantOverview(db, user) };
    });
  }

  @Post('grants')
  grant(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identitySubmission(request, reply, 'grant_create', 'MANAGER', () => () => readJson(request),
      async (db, user, data, requestId) => {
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
    return identitySubmission(request, reply, 'grant_revoke', 'MANAGER', () => () => readJson(request),
      async (db, user, data, requestId) => {
        fields(data);
        requireInput(identifier(grant));
        await revokeGrant(db, user, requestId, grant);
        return ok;
      });
  }

  @Post('qr')
  issueQr(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identitySubmission(request, reply, 'qr_issue', 'MANAGER', () => () => readJson(request),
      async (db, user, data) => {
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
    return identitySubmission(request, reply, 'qr_lookup', null, (user) => {
      operational(user);
      return () => readJson(request);
    }, async (db, user, data) => {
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
    return identitySubmission(request, reply, 'import_preview', 'MANAGER', () => {
      requireInput(importInstalled, 404, 'NOT_FOUND');
      // Unreadable content is answered like an invalid workbook.
      return async () => {
        try {
          return await readJson(request, IMPORT_BODY_LIMIT);
        } catch (error) {
          if (error instanceof Rejected && error.status === 400) return null;
          throw error;
        }
      };
    }, async (db, user, data) => data === null
      ? { status: 400, body: { code: 'IMPORT_INVALID', errors: ['Dữ liệu xem trước không hợp lệ'] } }
      : previewImport(db, user, data, references()));
  }

  @Post('import/confirm')
  confirm(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return identitySubmission(request, reply, 'import_confirm', 'MANAGER', () => {
      requireInput(importInstalled, 404, 'NOT_FOUND');
      return () => readJson(request, IMPORT_BODY_LIMIT);
    }, async (db, user, data) => {
      fields(data, 'previewId', 'tables');
      requireInput(typeof data.previewId === 'string' && data.previewId.length === 32 && /^[a-f0-9]{32}$/.test(data.previewId));
      return confirmImport(db, user, data.previewId, data.tables, references());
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

// A write that waited too long behind another one changed nothing and is safe to send again with its key.
async function waiting<T>(work: () => Promise<T>) {
  try {
    return await work();
  } catch (error) {
    const code = (error as { code?: unknown }).code;
    if (code === '55P03' || code === '57014' || code === '40P01') throw new Rejected(503, 'BUSY', 1);
    throw error;
  }
}

// X06. Too many tickets, or too long to calculate or to read: said as such, with no figures.
function reportLimit(error: unknown) {
  if (error instanceof Rejected) return error.code === 'REPORT_TICKETS' || error.code === 'REPORT_TIME' ? error.code : null;
  const { code, message } = error as { code?: unknown; message?: unknown };
  if (code === '57014' || message === 'Query read timeout') return 'REPORT_TIME';
  if (code === '55P03' || code === '40P01') throw new Rejected(503, 'BUSY', 1);
  return null;
}

// Until checklist.sql is installed the Checklist is not there for anyone; after that the role is checked,
// before any object is looked up.
function admitChecklist(user: User, roles: Role[]) {
  requireInput(checklistInstalled, 404, 'NOT_FOUND');
  requireInput(roles.includes(user.role), 403, 'ROLE');
}

function checklistRead(request: IncomingMessage, reply: Reply, operation: string, roles: Role[],
  work: (db: PoolClient, user: User) => Promise<object>) {
  return business(request, reply, operation, async (db, user) => {
    admitChecklist(user, roles);
    return { status: 200, body: await work(db, user) };
  }, { identity: true });
}

function checklistWrite<T>(request: IncomingMessage, reply: Reply, operation: string, roles: Role[], limit: number,
  parse: (data: Body) => T, work: (db: PoolClient, user: User, input: T, key: string) => Promise<Result>) {
  return submission(request, reply, operation, (user) => {
    admitChecklist(user, roles);
    noQuery(request);
    const key = idempotencyKey(request);
    return async () => ({ key, data: parse(await readJson(request, limit)) });
  }, (db, user, { key, data }) => waiting(() => work(db, user, data, key)), { identity: true });
}

@Controller('v2/checklist')
class ChecklistController {
  @Get('assets')
  assets(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return checklistRead(request, reply, 'checklist_assets', ['OPERATOR', 'MANAGER'], (db, user) => {
      noQuery(request);
      return user.role === 'MANAGER' ? checklistVehicles(db, user, null, [])
        : checklistVehicles(db, user, equipmentVisibility('$2', '$3', '$4'), [user.site, user.role, user.member, now()]);
    });
  }

  @Get('form')
  form(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return checklistRead(request, reply, 'checklist_form', ['MANAGER'], async (db, user) => {
      noQuery(request);
      const view = await managerForm(db, user);
      await ensureSessionCurrent(db, user);
      return view;
    });
  }

  @Post('forms/:id/versions')
  publish(@Param('id') form: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return checklistWrite(request, reply, 'checklist_publish', ['MANAGER'], BODY_LIMIT.publish, parsePublish,
      (db, user, data, key) => publishForm(db, user, form, data, key));
  }

  @Get('assets/:equipment/form')
  vehicle(@Param('equipment') equipment: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return checklistRead(request, reply, 'checklist_vehicle', ['OPERATOR', 'MANAGER'], (db, user) => {
      noQuery(request);
      requireInput(identifier(equipment), 404, 'NOT_FOUND');
      return vehicleForm(db, user, equipment, timestamp => equipmentAccess(db, user, equipment, true, timestamp));
    });
  }

  @Post('assets/:equipment/submissions')
  submit(@Param('equipment') equipment: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return checklistWrite(request, reply, 'checklist_submit', ['OPERATOR'], BODY_LIMIT.submit, parseSubmission,
      (db, user, data, key) => {
        requireInput(identifier(equipment), 404, 'NOT_FOUND');
        return submitChecklist(db, user, equipment, data, key,
          timestamp => equipmentAccess(db, user, equipment, true, timestamp));
      });
  }

  @Get('assets/:equipment/submissions')
  submissions(@Param('equipment') equipment: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return checklistRead(request, reply, 'checklist_submissions', ['OPERATOR', 'MANAGER'], (db, user) => {
      requireInput(identifier(equipment), 404, 'NOT_FOUND');
      return submissionList(db, user, equipment, query(request),
        timestamp => equipmentAccess(db, user, equipment, true, timestamp));
    });
  }

  @Get('submissions/:id')
  one(@Param('id') id: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return checklistRead(request, reply, 'checklist_submission', ['OPERATOR', 'MANAGER'], (db, user) => {
      noQuery(request);
      requireInput(identifier(id), 404, 'NOT_FOUND');
      return submissionView(db, user, id, equipment => equipmentAccess(db, user, equipment, true, now()));
    });
  }

  @Get('assets/:equipment/issues')
  issues(@Param('equipment') equipment: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return checklistRead(request, reply, 'checklist_issues', ['MANAGER'],
      (db, user) => issuesView(db, user, equipment, query(request)));
  }

  @Get('assets/:equipment/periods')
  periods(@Param('equipment') equipment: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return checklistRead(request, reply, 'checklist_periods', ['MANAGER'],
      (db, user) => periodsView(db, user, equipment, query(request)));
  }

  private decide(request: IncomingMessage, reply: Reply, equipment: string, action: Action, target: string | null) {
    return checklistWrite(request, reply, 'checklist_' + action.toLowerCase(), ['MANAGER'], BODY_LIMIT.decision,
      data => parseDecision(action, data), (db, user, data, key) => {
        requireInput(target === null || identifier(target), 404, 'NOT_FOUND');
        return decideInBook(db, user, equipment, action, target, data, key, cycleInstalled);
      });
  }

  @Post('assets/:equipment/issues/:issue/decisions')
  resolve(@Param('equipment') equipment: string, @Param('issue') issue: string, @Req() request: IncomingMessage,
    @Res() reply: Reply) {
    return this.decide(request, reply, equipment, 'RESOLVE', issue);
  }

  @Post('assets/:equipment/submissions/:id/mark')
  mark(@Param('equipment') equipment: string, @Param('id') id: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return this.decide(request, reply, equipment, 'MARK', id);
  }

  @Post('assets/:equipment/meter')
  meter(@Param('equipment') equipment: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return this.decide(request, reply, equipment, 'METER', null);
  }

  @Post('assets/:equipment/periods/:day/close')
  close(@Param('equipment') equipment: string, @Param('day') day: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return this.decide(request, reply, equipment, 'LOCK', day);
  }

  @Post('assets/:equipment/proposals/:proposal/decisions')
  proposal(@Param('equipment') equipment: string, @Param('proposal') proposal: string, @Req() request: IncomingMessage,
    @Res() reply: Reply) {
    return this.decide(request, reply, equipment, 'DECIDE', proposal);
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
    return submission(request, reply, 'photo', (user) => admitPhoto(request, user), photoUpload);
  }

  @Post('v1/repairs')
  report(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return this.writeRepair(request, reply, 'report');
  }

  @Post('v1/repairs/:id/assign')
  assign(@Param('id') repairId: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return this.writeRepair(request, reply, 'assign', repairId);
  }

  @Post('v1/repairs/:id/close')
  close(@Param('id') repairId: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return this.writeRepair(request, reply, 'close', repairId);
  }

  private writeRepair(request: IncomingMessage, reply: Reply, action: RepairAction, repairId?: string) {
    return submission(request, reply, action, (user) => admitRepair(request, user, action),
      (db, user, { key, data }, requestId) => repairWrite(db, user, requestId, action, key, data, repairId));
  }
}

@Module({ controllers: [LocalController, IdentityController, ChecklistController] })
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
        to_regclass('public.offline_owner') IS NOT NULL AS offline,
        to_regclass('public.employee_approval') IS NOT NULL AS input,
        to_regclass('public.checklist_book') IS NOT NULL AS checklist,
        EXISTS (SELECT FROM pg_attribute WHERE attrelid = to_regclass('public.repair')
          AND attname = 'reassignments') AS reassign,
        EXISTS (SELECT FROM pg_attribute WHERE attrelid = to_regclass('public.account')
          AND attname = 'reset_ms') AS recovery,
        EXISTS (SELECT FROM pg_attribute WHERE attrelid = to_regclass('public.maintenance_cycle')
          AND attname = 'arrived_ms') AS carry`,
    );
    importInstalled = schema.installed;
    lifeInstalled = schema.life;
    journalInstalled = schema.journal;
    planInstalled = schema.plan;
    cycleInstalled = schema.cycle;
    batchInstalled = schema.batch;
    offlineInstalled = schema.offline;
    reassignInstalled = schema.reassign;
    recoveryInstalled = schema.recovery;
    carryInstalled = schema.carry;
    inputInstalled = schema.input;
    checklistInstalled = schema.checklist;
  }
  const app = await NestFactory.create<NestExpressApplication>(LocalModule, { bodyParser: false, logger: false, abortOnError: false });
  app.disable('x-powered-by');
  // With real accounts the home page is the one application. The synthetic demonstration keeps its own page.
  if (sessionMode === 'identity' && existsSync(join(webRoot, 'app', 'index.html'))) {
    app.use((request: IncomingMessage, _reply: unknown, next: () => void) => {
      if (/^\/(index\.html)?(\?|$)/.test(request.url ?? '')) request.url = '/app/index.html';
      next();
    });
  }
  app.useStaticAssets(webRoot, { dotfiles: 'deny' });
  limitRequestTime(app.getHttpServer());
  await app.listen(port, '127.0.0.1');
  return app;
}
