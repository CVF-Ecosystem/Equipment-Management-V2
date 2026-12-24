// W01 and W02: the form of a site, what operators submit, and reading it back. The manager's book is in
// checklist-book.ts. Every write locks in one order (member, equipment, assignment and grant, form, book,
// schedules) and reads the server time only after its locks.
import type { PoolClient } from 'pg';
import { append, calculationOf, currentStay, listBooks, lockBook, normalizeAnswers, openModel, priorWrite, readBook,
  readingId, savedState, storeWrite } from './checklist-model';
import type { Saved } from './checklist-model';
import { presentBook, vietnamDate } from './cycle';
import { hash, id, identifier, note, requireInput } from './http';
import type { Result, User } from './http';
import { ensureSessionCurrent } from './identity';
import { memberNames } from './names';
import { lockRequest } from './requests';
import { now } from './runtime';

export type Question = { id: string; label: string; required: boolean };
type Answer = { id: string; value: string | null };
type Form = { version: number; questions: Question[] };
export type Submission = { formId: string; formVersion: number; atMs: number; meter: string | null;
  meterChanged: boolean; answers: Answer[] };
export type Publish = { expectedVersion: number; reason: string;
  questions: { id: string | null; label: string; required: boolean }[] };
// Current access to the vehicle at a server time, the same check the other routes use. Answers 404 without it.
export type Access = (timestamp: number) => Promise<void>;

export const BODY_LIMIT = { submit: 131_072, publish: 65_536, decision: 16_384 };
const QUESTIONS = 50;
const LABEL = 200;
const VALUE = 500;
const PAGE = 100;

// Offered to a manager of a site that has no form yet, and published by the sample data of a new install.
export const EXAMPLE_FORM = [
  { id: 'Q1', label: 'Đèn, còi và tín hiệu hoạt động tốt', required: true },
  { id: 'Q2', label: 'Phanh và tay lái hoạt động tốt', required: true },
  { id: 'Q3', label: 'Không rò rỉ dầu hoặc nước làm mát', required: true },
  { id: 'Q4', label: 'Lốp hoặc xích không hư hỏng', required: true },
  { id: 'Q5', label: 'Ghi chú khác', required: false },
];

export const formId = (site: string) => 'F-' + site;

export function exactly(data: Record<string, unknown>, required: string[], optional: string[] = []) {
  requireInput(required.every(name => Object.hasOwn(data, name)) &&
    Object.keys(data).every(name => required.includes(name) || optional.includes(name)));
}

export const count = (value: unknown, least: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= least;

export const hoursText = (value: unknown): value is string => typeof value === 'string' &&
  /^(0|[1-9]\d{0,12})\.\d{3}$/.test(value) && Number.isSafeInteger(Number(value.replace('.', '')));

export function reasonText(value: unknown) {
  requireInput(typeof value === 'string' && note(value.trim()), 400, 'REASON_REQUIRED');
  return value.trim().normalize('NFC');
}

const fields = (value: unknown): Record<string, unknown> => {
  requireInput(value !== null && typeof value === 'object' && !Array.isArray(value));
  return value as Record<string, unknown>;
};

export function parseSubmission(data: Record<string, unknown>): Submission {
  exactly(data, ['formId', 'formVersion', 'atMs', 'answers'], ['meter', 'meterChanged']);
  const { formId: form, formVersion, atMs, answers, meter = null, meterChanged = false } = data;
  requireInput(identifier(form) && count(formVersion, 1) && count(atMs, 0) && typeof meterChanged === 'boolean');
  requireInput(meter === null || hoursText(meter));
  // A replacement is reported with the reading it starts at, never on its own.
  requireInput(!meterChanged || meter !== null);
  requireInput(Array.isArray(answers) && answers.length <= QUESTIONS);
  const rows = answers.map(row => {
    const { id: question, value } = fields(row);
    exactly(fields(row), ['id', 'value']);
    requireInput(identifier(question) && (value === null || typeof value === 'string'));
    const text = value === null ? null : value.trim().normalize('NFC') || null;
    requireInput(text === null || (!text.includes('\0') && [...text].length <= VALUE));
    return { id: question, value: text };
  });
  requireInput(new Set(rows.map(row => row.id)).size === rows.length);
  rows.sort((left, right) => left.id < right.id ? -1 : 1);
  return { formId: form, formVersion, atMs, meter, meterChanged, answers: rows };
}

export function parsePublish(data: Record<string, unknown>): Publish {
  exactly(data, ['expectedVersion', 'questions', 'reason']);
  const { expectedVersion, questions, reason } = data;
  requireInput(count(expectedVersion, 0) && Array.isArray(questions) && questions.length >= 1 && questions.length <= QUESTIONS);
  const rows = questions.map(row => {
    exactly(fields(row), ['label', 'required'], ['id']);
    const { id: question = null, label, required } = fields(row);
    requireInput((question === null || (identifier(question) && question.length <= 64)) && typeof required === 'boolean');
    requireInput(typeof label === 'string');
    const text = label.trim().normalize('NFC');
    requireInput(text && !text.includes('\0') && [...text].length <= LABEL);
    return { id: question, label: text, required };
  });
  const given = rows.flatMap(row => row.id ?? []);
  requireInput(new Set(given).size === given.length);
  return { expectedVersion, questions: rows, reason: reasonText(reason) };
}

async function latestForm(db: PoolClient, site: string): Promise<Form | undefined> {
  return (await db.query<Form>(`SELECT version, questions FROM checklist_form WHERE site = $1
    ORDER BY version DESC LIMIT 1`, [site])).rows[0];
}

const formLock = (db: PoolClient, site: string, mode: 'xact_lock' | 'xact_lock_shared') =>
  db.query(`SELECT pg_advisory_${mode}(hashtextextended($1, 0))`, [`checklist-form:${site}`]);

export async function publishForm(db: PoolClient, user: User, form: string, data: Publish, key: string): Promise<Result> {
  await lockRequest(db, user, 'checklist', key);
  // Another site's form is not there at all.
  requireInput(form === formId(user.site), 404, 'NOT_FOUND');
  // Submissions hold the shared side, so a publication never lands in the middle of one.
  await formLock(db, user.site, 'xact_lock');
  await ensureSessionCurrent(db, user);
  const timestamp = now();
  const fingerprint = hash(JSON.stringify(['publish', form, data]));
  const prior = await priorWrite(db, user, key, fingerprint);
  if (prior) return { status: 200, body: prior };

  const { rows } = await db.query<Form>('SELECT version, questions FROM checklist_form WHERE site = $1 ORDER BY version', [user.site]);
  requireInput(data.expectedVersion === rows.length, 409, 'STALE');
  // A new question gets a number no version of this form has used.
  const used = [...rows.flatMap(row => row.questions), ...data.questions].map(row => /^Q(\d{1,9})$/.exec(row.id ?? '')?.[1]);
  let next = Math.max(0, ...used.map(Number).filter(Number.isFinite));
  const questions = data.questions.map(row => ({ id: row.id ?? 'Q' + ++next, label: row.label, required: row.required }));
  const version = rows.length + 1;
  await db.query(`INSERT INTO checklist_form(site, version, effective_ms, publisher, reason, questions)
    VALUES ($1, $2, $3, $4, $5, $6)`, [user.site, version, timestamp, user.member, data.reason, JSON.stringify(questions)]);
  const body = { formId: form, formVersion: version };
  await storeWrite(db, user, key, fingerprint, body);
  return { status: 201, body };
}

export async function managerForm(db: PoolClient, user: User) {
  const { rows } = await db.query<Form & { effectiveMs: number; publisher: string; reason: string }>(`SELECT version,
    effective_ms::double precision AS "effectiveMs", publisher, reason, questions FROM checklist_form
    WHERE site = $1 ORDER BY version DESC`, [user.site]);
  const latest = rows.at(0);
  return { formId: formId(user.site), formVersion: latest?.version ?? 0, questions: latest?.questions ?? [],
    serverMs: now(), versions: rows, ...(!latest && { example: EXAMPLE_FORM }),
    limits: { questions: QUESTIONS, label: LABEL, value: VALUE },
    ...await memberNames(db, user.site, rows.map(row => row.publisher)) };
}

async function vehicle(db: PoolClient, site: string, equipment: string, lock = false) {
  requireInput(identifier(equipment), 404, 'NOT_FOUND');
  const { rows: [found] } = await db.query<{ code: string; lifecycle: string }>(
    `SELECT code, lifecycle FROM equipment WHERE site = $1 AND id = $2 ${lock ? 'FOR SHARE' : ''}`, [site, equipment]);
  requireInput(found, 404, 'NOT_FOUND');
  return found;
}

export async function vehicleForm(db: PoolClient, user: User, equipment: string, access: Access) {
  if (user.role === 'MANAGER') {
    await vehicle(db, user.site, equipment);
    return { equipment, ...await managerForm(db, user) };
  }
  await access(now());
  const form = await latestForm(db, user.site);
  const stay = await currentStay(db, user.site, equipment);
  await ensureSessionCurrent(db, user);
  return { equipment, formId: formId(user.site), formVersion: form?.version ?? 0, questions: form?.questions ?? [],
    serverMs: now(), arrivedMs: stay ?? 0, limits: { questions: QUESTIONS, label: LABEL, value: VALUE } };
}

// W01. The person must have had the vehicle when the reading was taken, by the official assignment or a
// temporary one. One cancelled or revoked later still counts for what happened before that moment.
async function assignedAt(db: PoolClient, user: User, equipment: string, at: number) {
  const { rows: [{ found }] } = await db.query<{ found: boolean }>(`SELECT
    EXISTS (SELECT 1 FROM operator_equipment a WHERE a.site = $1 AND a.actor = $2 AND a.equipment = $3)
    OR EXISTS (SELECT 1 FROM catalog_assignment a JOIN employee p ON (p.site, p.id) = (a.site, a.employee)
      WHERE a.site = $1 AND p.member_id = $2 AND a.equipment = $3 AND a.starts_ms <= $4::bigint AND a.ends_ms > $4::bigint
        AND (a.cancelled_ms IS NULL OR a.cancelled_ms > $4::bigint))
    OR EXISTS (SELECT 1 FROM equipment_grant g WHERE g.site = $1 AND g.member = $2 AND g.equipment = $3
      AND g.starts_ms <= $4::bigint AND g.ends_ms > $4::bigint
      AND (g.revoked_ms IS NULL OR g.revoked_ms > $4::bigint)) AS found`, [user.site, user.member, equipment, at]);
  requireInput(found, 403, 'NOT_ASSIGNED_THEN');
}

export async function submitChecklist(db: PoolClient, user: User, equipment: string, data: Submission, key: string,
  access: Access): Promise<Result> {
  await lockRequest(db, user, 'checklist', key);
  await vehicle(db, user.site, equipment, true);
  // Hold the rows the permission rests on, so that a revocation waits for this submission or comes before it.
  await db.query(`SELECT 1 FROM catalog_assignment a JOIN employee p ON (p.site, p.id) = (a.site, a.employee)
    WHERE a.site = $1 AND p.member_id = $2 AND a.equipment = $3 FOR SHARE OF a`, [user.site, user.member, equipment]);
  await db.query('SELECT 1 FROM equipment_grant WHERE site = $1 AND member = $2 AND equipment = $3 FOR SHARE',
    [user.site, user.member, equipment]);
  await formLock(db, user.site, 'xact_lock_shared');
  const stay = await currentStay(db, user.site, equipment);
  // A vehicle that left has no book to lock; the access check below refuses it.
  const book = stay === null ? undefined : await lockBook(db, user.site, equipment, stay, true);

  await ensureSessionCurrent(db, user);
  const timestamp = now();
  await access(timestamp);
  const fingerprint = hash(JSON.stringify(['submit', equipment, data.formId, data.formVersion, data.atMs, data.meter,
    data.meterChanged, data.answers]));
  const prior = await priorWrite(db, user, key, fingerprint);
  if (prior) return { status: 200, body: prior };
  requireInput(book, 404, 'NOT_FOUND');

  const form = await latestForm(db, user.site);
  requireInput(form, 409, 'NO_FORM');
  requireInput(data.formId === formId(user.site) && data.formVersion <= form.version, 400, 'UNKNOWN_FORM');
  // The person has to look at the new form; nothing is carried over for them.
  requireInput(data.formVersion === form.version, 409, 'FORM_CHANGED');
  requireInput(data.answers.every(answer => form.questions.some(question => question.id === answer.id)), 400, 'UNKNOWN_QUESTION');
  requireInput(data.atMs <= timestamp, 400, 'FUTURE');
  requireInput(data.atMs >= book.stayMs, 409, 'BEFORE_ARRIVAL');
  await assignedAt(db, user, equipment, data.atMs);
  const content = normalizeAnswers(form, data.answers.map(row => ({ question: row.id, value: row.value })), false);
  requireInput(content);

  const submission = id();
  const reading = data.meter === null ? null : readingId(book.seq + 1);
  let model = null;
  if (reading) {
    model = openModel(user.site, equipment, savedState(book));
    const received = model.receive({ site: user.site, asset: equipment, id: reading, at: new Date(data.atMs).toISOString(),
      value: data.meter!, valid: true, ...(data.meterChanged && { replaced: true }) });
    if (received.status !== 'ACCEPTED' && received.status !== 'HISTORICAL') throw new Error('reading ' + received.status);
  }
  const answers = content.answers.map(row => ({ id: row.question, value: row.value }));
  const saved = await append(db, user, book, { kind: 'SUBMISSION', recordedMs: timestamp, submission, atMs: data.atMs, reading,
    data: { formVersion: form.version, answers, missing: content.missing, meter: data.meter,
      meterChanged: data.meterChanged } }, model);
  const body = { id: submission, equipment, received: true, atMs: data.atMs, receivedMs: timestamp,
    formVersion: form.version, meter: data.meter, meterChanged: data.meterChanged, missing: content.missing,
    ...calculationOf(saved, reading) };
  await storeWrite(db, user, key, fingerprint, body);
  return { status: 201, body };
}

type Stored = { id: string; book: string; actor: string; atMs: number; receivedMs: number; reading: string | null;
  data: { formVersion: number; answers: Answer[]; missing: string[]; meter: string | null; meterChanged: boolean } };

const submissionColumns = `n.submission AS id, n.book, n.actor, n.at_ms::double precision AS "atMs",
  n.recorded_ms::double precision AS "receivedMs", n.reading, n.data`;

// One stored submission as a reader sees it. The mark and the calculation are as they stand now.
function shown(row: Stored, saved: Saved | null, names: boolean) {
  const raw = saved && row.reading ? [...saved.conflicts.readings, ...saved.historicalReadings]
    .find(item => item.id === row.reading) : undefined;
  return { id: row.id, atMs: row.atMs, receivedMs: row.receivedMs, formVersion: row.data.formVersion, answers: row.data.answers,
    missing: row.data.missing, meter: row.data.meter, meterChanged: row.data.meterChanged, marked: raw?.replaced === true,
    ...calculationOf(saved, row.reading), ...(names && { operator: row.actor }) };
}

export async function submissionView(db: PoolClient, user: User, submission: string, access: (equipment: string) => Promise<void>) {
  const manager = user.role === 'MANAGER';
  const { rows: [row] } = await db.query<Stored & { equipment: string }>(`SELECT ${submissionColumns}, b.equipment
    FROM checklist_entry n JOIN checklist_book b ON (b.site, b.id) = (n.site, n.book)
    WHERE n.submission = $1 AND n.site = $2 AND ($3 OR n.actor = $4)`, [submission, user.site, manager, user.member]);
  requireInput(row, 404, 'NOT_FOUND');
  // Without the vehicle an operator no longer reads even their own submissions of it.
  if (!manager) await access(row.equipment);
  const { code } = await vehicle(db, user.site, row.equipment);
  const { rows: [form] } = await db.query<Form>('SELECT version, questions FROM checklist_form WHERE site = $1 AND version = $2',
    [user.site, row.data.formVersion]);
  const saved = savedState(await readBook(db, user.site, row.equipment, row.book));
  await ensureSessionCurrent(db, user);
  return { ...shown(row, saved, manager), received: true, equipment: row.equipment, code, book: row.book,
    formId: formId(user.site), questions: form.questions,
    ...(manager && await memberNames(db, user.site, [row.actor])) };
}

export function calendarDay(value: string) {
  const ms = Date.parse(value + 'T00:00:00Z');
  requireInput(/^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value);
  return value;
}

// The days asked for, the present month in Vietnam when none are.
export function dayRange(params: URLSearchParams) {
  const today = vietnamDate(now());
  const [year, month] = today.split('-').map(Number);
  const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  const from = calendarDay(params.get('from') ?? today.slice(0, 8) + '01');
  const through = calendarDay(params.get('through') ?? end);
  requireInput(from <= through);
  return { from, through };
}

export function queryOf(params: URLSearchParams, allowed: string[]) {
  for (const name of params.keys()) requireInput(allowed.includes(name) && params.getAll(name).length === 1);
  return params;
}

export async function submissionList(db: PoolClient, user: User, equipment: string, params: URLSearchParams, access: Access) {
  const manager = user.role === 'MANAGER';
  queryOf(params, ['from', 'through', 'after', ...(manager ? ['book'] : [])]);
  const { from, through } = dayRange(params);
  const after = /^(\d{1,15})_([0-9a-f]{32})$/.exec(params.get('after') ?? '');
  requireInput(!params.has('after') || after);
  if (!manager) await access(now());
  const { code } = await vehicle(db, user.site, equipment);
  // Days are Vietnam days, seven hours ahead of UTC all year.
  const starts = Date.parse(from + 'T00:00:00+07:00');
  const ends = Date.parse(through + 'T00:00:00+07:00') + 86_400_000;
  const book = params.get('book');
  if (book !== null) requireInput(identifier(book) && await readBook(db, user.site, equipment, book), 404, 'NOT_FOUND');
  const { rows } = await db.query<Stored>(`SELECT ${submissionColumns} FROM checklist_entry n
    JOIN checklist_book b ON (b.site, b.id) = (n.site, n.book)
    WHERE b.site = $1 AND b.equipment = $2 AND n.submission IS NOT NULL AND n.at_ms >= $3 AND n.at_ms < $4
      AND ($5::text IS NULL OR b.id = $5) AND ($6 OR n.actor = $7)
      AND ($8::bigint IS NULL OR (n.at_ms, n.submission) < ($8, $9))
    ORDER BY n.at_ms DESC, n.submission DESC LIMIT $10`,
  [user.site, equipment, starts, ends, book, manager, user.member, after?.[1] ?? null, after?.[2] ?? null, PAGE + 1]);
  const items = rows.slice(0, PAGE);
  const states = new Map<string, Saved | null>();
  for (const id of new Set(items.map(row => row.book))) {
    states.set(id, savedState(await readBook(db, user.site, equipment, id)));
  }
  const versions = [...new Set(items.map(row => row.data.formVersion))];
  const { rows: forms } = await db.query<Form>(
    'SELECT version, questions FROM checklist_form WHERE site = $1 AND version = ANY($2::integer[])', [user.site, versions]);
  const last = items.at(-1);
  await ensureSessionCurrent(db, user);
  return { equipment, code, from, through,
    items: items.map(row => ({ ...shown(row, states.get(row.book) ?? null, manager), book: row.book })),
    forms: Object.fromEntries(forms.map(form => [form.version, form.questions])),
    ...(rows.length > PAGE && last && { next: `${last.atMs}_${last.id}` }),
    ...(manager && { books: await listBooks(db, user.site, equipment) }),
    ...(manager && await memberNames(db, user.site, items.map(row => row.actor))) };
}

// The vehicles of the Checklist screens: an operator's own, or all of a site with what needs its manager.
export async function checklistVehicles(db: PoolClient, user: User, visible: string | null, values: unknown[]) {
  if (visible !== null) {
    const { rows } = await db.query(`SELECT e.id, e.code, c.name FROM equipment e
      LEFT JOIN catalog_equipment c ON (c.site, c.equipment) = (e.site, e.id)
      WHERE e.site = $1 AND e.lifecycle = 'ACTIVE' AND ${visible} ORDER BY e.code, e.id`, values);
    await ensureSessionCurrent(db, user);
    return { assets: rows, serverMs: now() };
  }
  const { rows } = await db.query<{ lifecycle: string; book: string | null; review: boolean | null; conflicts: number;
    meter: boolean; marks: number; proposals: number; latest_day: string | null; latest_value: string | null;
    id: string; code: string; name: string | null }>(`
    SELECT e.id, e.code, c.name, e.lifecycle, b.id AS book, b.review, b.conflicts, b.meter, b.marks, b.proposals,
      b.latest_day, b.latest_value
    FROM equipment e LEFT JOIN catalog_equipment c ON (c.site, c.equipment) = (e.site, e.id)
    LEFT JOIN LATERAL (SELECT * FROM checklist_book b WHERE b.site = e.site AND b.equipment = e.id
      AND (e.lifecycle <> 'ACTIVE' OR ${presentBook})
      ORDER BY b.stay_ms DESC LIMIT 1) b ON true
    WHERE e.site = $1 AND (e.lifecycle = 'ACTIVE' OR b.id IS NOT NULL) ORDER BY e.code, e.id`, [user.site]);
  await ensureSessionCurrent(db, user);
  return { serverMs: now(), assets: rows.map(row => {
    const writable = row.lifecycle === 'ACTIVE';
    return { id: row.id, code: row.code, name: row.name, lifecycle: row.lifecycle, writable, book: row.book,
      // A book that can no longer be written has nothing left for a manager to do.
      review: writable && row.review === true, conflicts: row.conflicts ?? 0, meter: row.meter === true,
      marks: row.marks ?? 0, proposals: row.proposals ?? 0,
      latest: row.latest_value === null ? null : { day: row.latest_day, value: row.latest_value } };
  }) };
}
