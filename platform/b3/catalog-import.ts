import type { PoolClient } from 'pg';
import { hash, id, identifier, Rejected, requireInput } from './http';
import type { User } from './http';
import { ensureSessionCurrent } from './identity';
import { now } from './runtime';

const DAY_MS = 86_400_000;
const sheets = ['Nhóm', 'Loại hư hỏng', 'Nhân viên', 'Thiết bị', 'Phân công'];
const widths = [2, 2, 2, 3, 4];
type Tables = string[][][];
type State = { version: number; counts: number[] };
type Preview = {
  session_hash: string;
  fingerprint: string;
  base_version: number;
  counts: number[];
  confirmed_ms: string | null;
  confirmed_version: number | null;
};

function report(sheet: number, row: number, column: number, reason: string) {
  const number = row + 2;
  return sheets[sheet] + ' · dòng ' + number + ' · ' + String.fromCharCode(65 + column) + number + ' · ' + reason;
}

// Match the workbook parser and catalog_equipment_code whitespace set.
export function trimCell(value: string) {
  return value.replace(/^[\u0009-\u000d\u001c-\u0020\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+|[\u0009-\u000d\u001c-\u0020\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+$/g, '');
}

export function code(value: string) {
  return trimCell(value).toUpperCase();
}

function equipmentId(codeValue: string) {
  // Keep longer or non-ASCII codes addressable by the existing routes.
  return identifier(codeValue) ? codeValue : '_' + hash(codeValue);
}

function workbook(value: unknown): { tables: Tables; errors: string[] } {
  const errors: string[] = [];
  const tables: Tables = [];
  if (!Array.isArray(value) || value.length !== sheets.length) {
    return { tables, errors: ['Cần đúng 5 bảng mẫu'] };
  }
  if (value.every((table) => Array.isArray(table) && table.length === 0)) {
    return { tables, errors: ['Cần ít nhất một dòng dữ liệu'] };
  }
  for (const [sheet, name] of sheets.entries()) {
    const rows: unknown = value[sheet];
    const data: string[][] = [];
    tables.push(data);
    if (!Array.isArray(rows) || rows.length > 200) {
      errors.push(name + ' · Cần mảng tối đa 200 dòng dữ liệu');
      continue;
    }
    for (const [row, cells] of rows.entries()) {
      if (!Array.isArray(cells) || cells.length !== widths[sheet]) {
        errors.push(report(sheet, row, 0, 'Sai số cột'));
        continue;
      }
      for (const [column, cell] of cells.entries()) {
        if (typeof cell !== 'string' || cell.length > 400 || [...cell].length > 200 || !trimCell(cell)
            || cell.includes('\0') || Buffer.from(cell).toString('utf8') !== cell) {
          errors.push(report(sheet, row, column, 'Cần ô chữ từ 1 đến 200 ký tự'));
        } else if (trimCell(cell).startsWith('=')) {
          errors.push(report(sheet, row, column, 'Không nhận công thức'));
        }
      }
      data.push(cells);
    }
  }
  return { tables, errors };
}

function utc(value: string) {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$/.test(value)
      || value.startsWith('0000')) return NaN;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value.slice(0, -1) + '.000Z'
    ? timestamp : NaN;
}

async function siteState(db: PoolClient, site: string, lock: 'SHARE' | 'UPDATE') {
  const { rows: [state] } = await db.query<State>(
    'SELECT counts, version FROM catalog_import_state WHERE site = $1 FOR ' + lock, [site],
  );
  requireInput(state, 404, 'NOT_FOUND');
  return state;
}

type Period = { start: number; end: number };
type Vehicle = { id: string; active: boolean; pending: boolean; periods: Period[] };
// What the site already has and a new file may refer to.
type Known = {
  groups: Set<string>;
  vehicles: Map<string, Vehicle>;
  people: Map<string, { role: string; active: boolean }>;
};
export type References = { life: boolean };

async function knownRecords(db: PoolClient, site: string, tables: Tables, options: References): Promise<Known> {
  const groups = await db.query<{ code: string }>(
    'SELECT code FROM catalog_group WHERE site = $1 AND code = ANY($2::text[])',
    [site, tables[3].map((row) => code(row[2]))]);
  const vehicles = await db.query<{ code: string; id: string; active: boolean; pending: boolean }>(`
    SELECT catalog_equipment_code(e.code) AS code, e.id, e.lifecycle = 'ACTIVE' AS active,
      ${options.life ? "EXISTS (SELECT FROM life_request l WHERE l.asset = c.asset AND l.status = 'PENDING')" : 'false'} AS pending
    FROM equipment e JOIN catalog_equipment c ON (c.site, c.equipment) = (e.site, e.id)
    WHERE e.site = $1 AND catalog_equipment_code(e.code) = ANY($2::text[])`,
  [site, tables[4].map((row) => code(row[0]))]);
  const periods = await db.query<{ equipment: string; start: string; end: string }>(`
    SELECT equipment, starts_ms AS start, ends_ms AS end FROM catalog_assignment
    WHERE site = $1 AND equipment = ANY($2::text[]) ${options.life ? 'AND cancelled_ms IS NULL' : ''}`,
  [site, vehicles.rows.map(({ id }) => id)]);
  // A locked account cannot be given a vehicle, the same as in a manual assignment.
  const people = await db.query<{ id: string; role: string; active: boolean }>(`
    SELECT e.id, e.role, e.active AND COALESCE(m.active, true) AS active
    FROM employee e LEFT JOIN member m ON (m.site, m.id) = (e.site, e.member_id)
    WHERE e.site = $1 AND e.id = ANY($2::text[])`, [site, tables[4].map((row) => code(row[1]))]);
  return {
    groups: new Set(groups.rows.map((row) => row.code)),
    vehicles: new Map(vehicles.rows.map((vehicle) => [vehicle.code, {
      ...vehicle,
      periods: periods.rows.filter(({ equipment }) => equipment === vehicle.id)
        .map(({ start, end }) => ({ start: Number(start), end: Number(end) })),
    }])),
    people: new Map(people.rows.map((person) => [person.id, person])),
  };
}

// Locks in the order a transfer and a reassignment take them: vehicle, people, then the catalog counter.
async function lockReferences(db: PoolClient, site: string, tables: Tables) {
  await db.query(`SELECT 1 FROM equipment WHERE site = $1 AND catalog_equipment_code(code) = ANY($2::text[])
    ORDER BY id FOR SHARE`, [site, tables[4].map((row) => code(row[0]))]);
  await db.query(`SELECT 1 FROM member m JOIN employee e ON (e.site, e.id) = (m.site, m.employee)
    WHERE e.site = $1 AND e.id = ANY($2::text[]) ORDER BY e.id FOR SHARE OF m, e`,
  [site, tables[4].map((row) => code(row[1]))]);
}

async function validate(db: PoolClient, site: string, tables: Tables, references?: References) {
  const known: Known = references
    ? await knownRecords(db, site, tables, references)
    : { groups: new Set(), vehicles: new Map(), people: new Map() };
  const approved = await db.query<{ code: string; role: string }>(
    'SELECT code, role FROM catalog_approved_employee WHERE site = $1', [site],
  );
  const roles = new Map(approved.rows.map(({ code, role }) => [code, role]));
  const keys = tables.slice(0, 4).map((rows) => rows.map(([value]) => code(value)));
  const { rows } = await db.query<{ sheet: number; code: string }>(`
    SELECT 0 AS sheet, code FROM catalog_group WHERE site = $1 AND code = ANY($2::text[])
    UNION ALL SELECT 1, code FROM catalog_fault_type WHERE site = $1 AND code = ANY($3::text[])
    UNION ALL SELECT 2, id FROM employee WHERE site = $1 AND id = ANY($4::text[])
    UNION ALL SELECT 3, catalog_equipment_code(code) FROM equipment
      WHERE site = $1 AND catalog_equipment_code(code) = ANY($5::text[])
    UNION ALL SELECT 3, desired.code FROM equipment e
      JOIN unnest($5::text[], $6::text[]) AS desired(code, id) ON desired.id = e.id WHERE e.site = $1
  `, [site, ...keys, keys[3].map(equipmentId)]);
  const existing = new Set(rows.map(({ sheet, code }) => sheet + ':' + code));
  const errors: string[] = [];
  const codes = keys.map(() => new Set<string>());
  const equipmentIds = new Set<string>();
  for (const [sheet, rows] of tables.slice(0, 4).entries()) {
    for (const [row, cells] of rows.entries()) {
      const key = keys[sheet][row];
      const duplicate = codes[sheet].has(key);
      if (duplicate || existing.has(sheet + ':' + key)) {
        errors.push(report(sheet, row, 0, duplicate ? 'Trùng mã trong bảng' : 'Mã đã có tại địa điểm'));
      }
      codes[sheet].add(key);
      if (sheet === 2 && !roles.has(key)) errors.push(report(sheet, row, 0, 'Mã chưa được duyệt tại địa điểm'));
      if (sheet === 3) {
        const assetId = equipmentId(key);
        if (!duplicate && equipmentIds.has(assetId)) errors.push(report(sheet, row, 0, 'Trùng mã định danh'));
        equipmentIds.add(assetId);
        const group = code(cells[2]);
        if (!codes[0].has(group) && !known.groups.has(group)) errors.push(report(sheet, row, 2, 'Không có nhóm tương ứng'));
      }
    }
  }

  const periods = new Map<string, Period[]>();
  for (const [row, [asset, person, starts, ends]] of tables[4].entries()) {
    const key = code(asset);
    const employee = code(person);
    const vehicle = codes[3].has(key) ? undefined : known.vehicles.get(key);
    if (!codes[3].has(key) && !vehicle) errors.push(report(4, row, 0, 'Không có xe tương ứng'));
    else if (vehicle && !vehicle.active) errors.push(report(4, row, 0, 'Xe không còn hoạt động tại địa điểm'));
    else if (vehicle?.pending) errors.push(report(4, row, 0, 'Xe đang chờ chuyển hoặc thanh lý'));
    const holder = codes[2].has(employee) ? { role: roles.get(employee), active: true } : known.people.get(employee);
    if (!holder) errors.push(report(4, row, 1, 'Không có nhân viên tương ứng'));
    else if (holder.role !== 'OPERATOR') errors.push(report(4, row, 1, 'Nhân viên cần vai trò vận hành'));
    else if (!holder.active) errors.push(report(4, row, 1, 'Nhân viên đã ngừng hoạt động hoặc tài khoản đang khóa'));
    const start = utc(starts);
    const end = utc(ends);
    if (!Number.isFinite(start)) errors.push(report(4, row, 2, 'Sai mốc UTC'));
    if (!Number.isFinite(end)) errors.push(report(4, row, 3, 'Sai mốc UTC'));
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    if (start >= end) {
      errors.push(report(4, row, 3, 'Kết thúc phải sau bắt đầu'));
      continue;
    }
    // Periods already in force for the vehicle are never ended by an import.
    const timeline = periods.get(key) ?? [...vehicle?.periods ?? []];
    if (timeline.some((period) => start < period.end && period.start < end)) {
      errors.push(report(4, row, 2, 'Trùng thời gian phân công xe'));
    }
    timeline.push({ start, end });
    periods.set(key, timeline);
  }
  return { errors, roles, known };
}

async function insertCatalog(db: PoolClient, site: string, tables: Tables, roles: Map<string, string>, known: Known) {
  const [groups, faultTypes, employees, equipment, assignments] = tables;
  const namedRows = (rows: string[][]) => JSON.stringify(rows.map(([value, name]) => [code(value), name]));
  await db.query(`
    INSERT INTO catalog_group(site, code, name)
      SELECT $1, cells->>0, cells->>1 FROM jsonb_array_elements($2) AS entry(cells)
  `,
    [site, namedRows(groups)]);
  await db.query(`
    INSERT INTO catalog_fault_type(site, code, name)
      SELECT $1, cells->>0, cells->>1 FROM jsonb_array_elements($2) AS entry(cells)
  `,
    [site, namedRows(faultTypes)]);
  await db.query(`
    INSERT INTO employee(site, id, member_id, display_name, role)
      SELECT $1, cells->>0, $1::text || '-' || (cells->>0), cells->>1, cells->>2
      FROM jsonb_array_elements($2) AS entry(cells)
  `, [site, JSON.stringify(employees.map(([value, name]) => [code(value), name, roles.get(code(value))]))]);
  const assets = JSON.stringify(equipment.map(([value, name, group]) => [equipmentId(code(value)), code(value), name, code(group)]));
  await db.query(`
    INSERT INTO equipment(site, id, code, lifecycle)
      SELECT $1, cells->>0, cells->>1, 'ACTIVE' FROM jsonb_array_elements($2) AS entry(cells)
  `, [site, assets]);
  await db.query(`
    INSERT INTO catalog_equipment(site, equipment, name, group_code)
      SELECT $1, cells->>0, cells->>2, cells->>3 FROM jsonb_array_elements($2) AS entry(cells)
  `, [site, assets]);
  await db.query(`
    INSERT INTO catalog_assignment(site, equipment, employee, starts_ms, ends_ms)
      SELECT $1, cells->>0, cells->>1, (cells->>2)::bigint, (cells->>3)::bigint
      FROM jsonb_array_elements($2) AS entry(cells)
  `, [site, JSON.stringify(assignments.map(([asset, person, starts, ends]) => [
    // A vehicle that arrived by transfer has a local id of its own.
    known.vehicles.get(code(asset))?.id ?? equipmentId(code(asset)), code(person), utc(starts), utc(ends),
  ]))]);
}

export async function previewImport(db: PoolClient, user: User, body: Record<string, unknown>, references?: References) {
  const { tables, errors } = workbook(Object.keys(body).length === 1 ? body.tables : undefined);
  if (errors.length) return { status: 400, body: { code: 'IMPORT_INVALID', errors } };
  const state = await siteState(db, user.site, 'SHARE');
  const validated = await validate(db, user.site, tables, references);
  if (validated.errors.length) return { status: 400, body: { code: 'IMPORT_INVALID', errors: validated.errors } };
  await ensureSessionCurrent(db, user);
  const previewId = id();
  const counts = tables.map((rows) => rows.length);
  await db.query(`
    INSERT INTO catalog_import_preview(id, site, actor, session_hash, fingerprint, base_version, counts)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
  `, [previewId, user.site, user.member, user.sessionKey, hash(JSON.stringify(tables)), state.version, counts]);
  return { status: 200, body: { previewId, counts } };
}

export async function confirmImport(
  db: PoolClient, user: User, previewId: string, value: unknown, references?: References,
) {
  const { tables, errors } = workbook(value);
  if (references && !errors.length) await lockReferences(db, user.site, tables);
  const state = await siteState(db, user.site, 'UPDATE');
  await ensureSessionCurrent(db, user);
  const { rows: [preview] } = await db.query<Preview>(`
    SELECT session_hash, fingerprint, base_version, counts, confirmed_ms, confirmed_version
      FROM catalog_import_preview WHERE id = $1 AND site = $2 AND actor = $3
  `, [previewId, user.site, user.member]);
  requireInput(preview, 404, 'NOT_FOUND');
  requireInput(errors.length === 0 && hash(JSON.stringify(tables)) === preview.fingerprint, 409, 'CONFLICT');
  if (preview.confirmed_ms !== null) {
    requireInput(now() < Number(preview.confirmed_ms) + DAY_MS, 409, 'CONFLICT');
    return { status: 200, body: { counts: preview.counts, version: preview.confirmed_version } };
  }
  requireInput(preview.session_hash === user.sessionKey && preview.base_version === state.version, 409, 'CONFLICT');
  const validated = await validate(db, user.site, tables, references);
  if (validated.errors.length) return { status: 409, body: { code: 'CONFLICT', errors: validated.errors } };
  try {
    await insertCatalog(db, user.site, tables, validated.roles, validated.known);
  } catch (error) {
    if ((error as { code?: string }).code === '23505') throw new Rejected(409, 'CONFLICT');
    throw error;
  }
  if (references?.life) {
    // A manager who opened one of these vehicles before this import must look again before assigning it.
    await db.query('UPDATE catalog_equipment SET version = version + 1 WHERE site = $1 AND equipment = ANY($2::text[])',
      [user.site, [...validated.known.vehicles.values()].map((vehicle) => vehicle.id)]);
  }
  await ensureSessionCurrent(db, user);
  const version = state.version + 1;
  const counts = state.counts.map((count, index) => count + preview.counts[index]);
  await db.query('UPDATE catalog_import_state SET counts = $2, version = $3 WHERE site = $1', [user.site, counts, version]);
  await db.query('UPDATE catalog_import_preview SET confirmed_ms = $2, confirmed_version = $3 WHERE id = $1',
    [previewId, now(), version]);
  return { status: 200, body: { counts: preview.counts, version } };
}

// A code an account administrator allows a later import to create. It creates no employee and no account.
export async function approveEmployee(db: PoolClient, user: User, requestId: string, employee: string, role: string) {
  await ensureSessionCurrent(db, user);
  const body = { code: employee, role };
  const added = await db.query(`INSERT INTO catalog_approved_employee(site, code, role) VALUES ($1, $2, $3)
    ON CONFLICT DO NOTHING`, [user.site, employee, role]);
  if (!added.rowCount) {
    const { rows: [approved] } = await db.query<{ role: string }>(
      'SELECT role FROM catalog_approved_employee WHERE site = $1 AND code = $2', [user.site, employee]);
    requireInput(approved.role === role, 409, 'CONFLICT');
    return { status: 200, body };
  }
  // Import makes the member id from the code, so neither may be in use.
  const member = `${user.site}-${employee}`;
  const taken = await db.query(`SELECT 1 FROM employee WHERE site = $1 AND (id = $2 OR member_id = $3)
    UNION ALL SELECT 1 FROM member WHERE site = $1 AND id = $3`, [user.site, employee, member]);
  requireInput(!taken.rowCount, 409, 'CONFLICT');
  await db.query(`INSERT INTO employee_approval(request_id, site, code, role, actor, occurred_ms)
    VALUES ($1, $2, $3, $4, $5, $6)`, [requestId, user.site, employee, role, user.member, now()]);
  return { status: 201, body };
}

export async function importStatus(db: PoolClient, user: User) {
  const state = await siteState(db, user.site, 'SHARE');
  await ensureSessionCurrent(db, user);
  return { status: 200, body: state };
}
