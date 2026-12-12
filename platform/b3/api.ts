import 'reflect-metadata';
import { Controller, Get, Module, Param, Post, Req, Res } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { createHash, randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { MIMEType } from 'node:util';
import { crc32, inflateSync } from 'node:zlib';
import type { PoolClient } from 'pg';
import { files, log, matches, now, pool, port, ready, webRoot } from './runtime';

const DAY_MS = 86_400_000;
const PNG_LIMIT = 64 * 1024;
const PNG_BODY_LIMIT = 68 * 1024;
const PNG_PIXELS_LIMIT = 256 * 1024;

type Role = 'OPERATOR' | 'MANAGER' | 'TECH';
type Operation = 'photo' | 'report' | 'assign' | 'close';
type User = { site: string; member: string; role: Role };
type Body = Record<string, unknown>;
type Repair = { id: string; state: 'REPORTED' | 'ASSIGNED' | 'CLOSED'; version: number };
type Result = { status: number; body: object };
type Reply = ServerResponse & { status(code: number): Reply; json(body: object): void };
type Cursor = { scope: string; value: string; id: string };

const cursors = new Map<string, Map<string, Cursor>>();

class Rejected extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

function requireInput(value: unknown, status = 400, code = 'INVALID'): asserts value {
  if (!value) throw new Rejected(status, code);
}

function identifier(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 1 && value.length <= 80 && !/[^A-Za-z0-9_-]/.test(value);
}

function note(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && !value.includes('\0') && [...value].length <= 500;
}

function hash(value: Buffer | string) {
  return createHash('sha256').update(value).digest('hex');
}

function id() {
  return randomUUID().replaceAll('-', '');
}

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
  let store = cursors.get(user.member);
  if (!store) {
    store = new Map();
    cursors.set(user.member, store);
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

async function authenticated(db: PoolClient, request: IncomingMessage): Promise<User> {
  const token = request.headers.authorization;
  const match = token?.match(/^Bearer ([AB])-([OMT])$/);
  requireInput(match && token === match[0], 401, 'SESSION');
  const [, site, suffix] = match;
  const member = `${site}-${suffix}`;
  const { rows: [entry] } = await db.query<{ role: Role }>(
    'SELECT role FROM member WHERE site = $1 AND id = $2 AND active FOR SHARE', [site, member],
  );
  requireInput(entry, 401, 'INACTIVE');
  return { site, member, role: entry.role };
}

async function equipmentAccess(db: PoolClient, user: User, equipment: string, activeOnly: boolean) {
  const { rowCount } = await db.query(`
    SELECT 1 FROM equipment e WHERE e.site = $1 AND e.id = $2
      AND (NOT $3::boolean OR e.lifecycle = 'ACTIVE')
      AND ($4::text <> 'OPERATOR' OR EXISTS (
        SELECT 1 FROM operator_equipment a WHERE a.site = e.site AND a.actor = $5 AND a.equipment = e.id
      ))
    FOR SHARE OF e`, [user.site, equipment, activeOnly, user.role, user.member]);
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

async function readJson(request: IncomingMessage): Promise<Body> {
  const type = request.headers['content-type']?.split(';')[0].trim().toLowerCase();
  requireInput(type === 'application/json', 415, 'TYPE');
  const bytes = await readBytes(request, 16_384);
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

async function transact<T>(work: (db: PoolClient) => Promise<T>): Promise<T> {
  const db = await pool.connect();
  let discard = false;
  try {
    await db.query('BEGIN');
    const result = await work(db);
    await db.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await db.query('ROLLBACK');
    } catch {
      discard = true;
    }
    throw error;
  } finally {
    db.release(discard);
  }
}

async function execute(reply: Reply, operation: string, work: (requestId: string) => Promise<Result>) {
  const requestId = randomUUID();
  const start = performance.now();
  let status: number;
  let body: object;
  reply.setHeader('X-Request-Id', requestId);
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
) {
  await execute(reply, operation, (requestId) => transact(async (db) => work(db, await authenticated(db, request), requestId)));
}

async function photoUpload(db: PoolClient, user: User, request: IncomingMessage): Promise<Result> {
  requireInput(user.role === 'OPERATOR', 403, 'ROLE');
  noQuery(request);
  const key = request.headers['idempotency-key'];
  requireInput(identifier(key));
  const contents = await readPhoto(request);
  const fingerprint = hash(contents);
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

async function priorRequest(
  db: PoolClient, user: User, operation: Operation, key: string, fingerprint: string, timestamp: number,
) {
  // Serialize attempts for the same key, including when no result row exists yet.
  const scope = `${user.site}:${user.member}:${operation}:${key}`;
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [scope]);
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
    const { rowCount } = await db.query(`SELECT 1 FROM member
      WHERE site = $1 AND id = $2 AND active AND role = 'TECH' FOR SHARE`, [user.site, data.assignee]);
    requireInput(rowCount === 1, 404, 'TECH');
    const { rows: [updated] } = await db.query<Repair>(`UPDATE repair SET assignee = $3, state = 'ASSIGNED', version = version + 1
      WHERE site = $1 AND id = $2 RETURNING id, state, version`, [user.site, repair.id, data.assignee]);
    return updated;
  }
  requireInput(note(data.work));
  requireInput(repair.state === 'ASSIGNED', 409, 'STATE');
  const { rows: [updated] } = await db.query<Repair>(`UPDATE repair SET work = $3, closed_ms = $4, state = 'CLOSED', version = version + 1
    WHERE site = $1 AND id = $2 RETURNING id, state, version`, [user.site, repair.id, data.work, timestamp]);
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
  let current: (Repair & { assignee: string | null }) | undefined;
  if (action === 'report') {
    requireInput(Object.keys(data).every((key) => ['equipmentId', 'description', 'attachmentIds'].includes(key)));
    requireInput(identifier(data.equipmentId) && note(data.description));
    await equipmentAccess(db, user, data.equipmentId, true);
  } else {
    requireInput(identifier(repairId));
    const { rows } = await db.query<Repair & { assignee: string | null }>(`SELECT id, state, version, assignee FROM repair
      WHERE site = $1 AND id = $2 FOR UPDATE`, [user.site, repairId]);
    current = rows[0];
    requireInput(current, 404, 'NOT_FOUND');
    requireInput(action !== 'close' || current.assignee === user.member, 403, 'ASSIGNEE');
  }

  // Canonicalize object property order while preserving array order and field presence.
  const ordered = Object.entries(data).sort(([left], [right]) => left.localeCompare(right));
  const fingerprint = hash(JSON.stringify([repairId ?? null, ordered]));
  const timestamp = now();
  const prior = await priorRequest(db, user, action, key, fingerprint, timestamp);
  if (prior) return { status: 200, body: prior.response };

  let repair: Repair;
  if (action === 'report') {
    repair = await createRepair(db, user, data, timestamp, requestId);
  } else {
    requireInput(current, 404, 'NOT_FOUND');
    repair = await changeRepair(db, user, current, action, data, timestamp);
  }
  await db.query(`INSERT INTO event(site, repair_id, version, actor, action, occurred_ms, request_id)
    VALUES ($1, $2, $3, $4, $5, $6, $7)`,
  [user.site, repair.id, repair.version, user.member, action.toUpperCase(), timestamp, requestId]);
  await db.query(`INSERT INTO request_result(site, actor, operation, request_key, fingerprint, repair_id, version, response, retry_until_ms)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
  [user.site, user.member, action, key, fingerprint, repair.id, repair.version, repair, timestamp + DAY_MS]);
  return { status: action === 'report' ? 201 : 200, body: repair };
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
      noQuery(request);
      return { status: 200, body: user };
    });
  }

  @Get('v1/equipment')
  equipment(@Req() request: IncomingMessage, @Res() reply: Reply) {
    return business(request, reply, 'equipment', async (db, user) => {
      const paging = paginate(request, user, 'equipment');
      const { rows } = await db.query<{ id: string; code: string; lifecycle: string }>(`
        SELECT e.id, e.code, e.lifecycle FROM equipment e WHERE e.site = $1
          AND ($2::text <> 'OPERATOR' OR EXISTS (
            SELECT 1 FROM operator_equipment a WHERE a.site = e.site AND a.actor = $3 AND a.equipment = e.id
          ))
          AND ($2 <> 'TECH' OR EXISTS (
            SELECT 1 FROM repair r WHERE r.site = e.site AND r.equipment = e.id AND r.assignee = $3
          ))
          AND ($4::text IS NULL OR (e.code, e.id) > ($4, $5::text))
        ORDER BY e.code, e.id LIMIT $6`,
      [user.site, user.role, user.member, paging.cursor?.value ?? null, paging.cursor?.id ?? null, paging.limit + 1]);
      return { status: 200, body: page(rows, paging, (row) => row.code) };
    });
  }

  @Get('v1/equipment/:id/repairs')
  history(@Param('id') equipment: string, @Req() request: IncomingMessage, @Res() reply: Reply) {
    return business(request, reply, 'history', async (db, user) => {
      requireInput(identifier(equipment));
      await equipmentAccess(db, user, equipment, false);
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

@Module({ controllers: [LocalController] })
class LocalModule {}

export async function start() {
  const app = await NestFactory.create<NestExpressApplication>(LocalModule, { bodyParser: false, logger: false, abortOnError: false });
  app.disable('x-powered-by');
  app.useStaticAssets(webRoot, { dotfiles: 'deny' });
  await app.listen(port, '127.0.0.1');
  return app;
}
