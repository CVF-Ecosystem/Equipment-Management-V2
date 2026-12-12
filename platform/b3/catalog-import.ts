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

function code(value: string) {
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

async function validate(db: PoolClient, site: string, tables: Tables) {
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
        if (!codes[0].has(code(cells[2]))) errors.push(report(sheet, row, 2, 'Không có nhóm tương ứng'));
      }
    }
  }

  const periods = new Map<string, { start: number; end: number }[]>();
  for (const [row, [asset, person, starts, ends]] of tables[4].entries()) {
    const key = code(asset);
    const employee = code(person);
    if (!codes[3].has(key)) errors.push(report(4, row, 0, 'Không có xe tương ứng'));
    if (!codes[2].has(employee)) errors.push(report(4, row, 1, 'Không có nhân viên tương ứng'));
    else if (roles.get(employee) !== 'OPERATOR') errors.push(report(4, row, 1, 'Nhân viên cần vai trò vận hành'));
    const start = utc(starts);
    const end = utc(ends);
    if (!Number.isFinite(start)) errors.push(report(4, row, 2, 'Sai mốc UTC'));
    if (!Number.isFinite(end)) errors.push(report(4, row, 3, 'Sai mốc UTC'));
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    if (start >= end) {
      errors.push(report(4, row, 3, 'Kết thúc phải sau bắt đầu'));
      continue;
    }
    const timeline = periods.get(key) ?? [];
    if (timeline.some((period) => start < period.end && period.start < end)) {
      errors.push(report(4, row, 2, 'Trùng thời gian phân công xe'));
    }
    timeline.push({ start, end });
    periods.set(key, timeline);
  }
  return { errors, roles };
}

async function insertCatalog(db: PoolClient, site: string, tables: Tables, roles: Map<string, string>) {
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
    equipmentId(code(asset)), code(person), utc(starts), utc(ends),
  ]))]);
}

export async function previewImport(db: PoolClient, user: User, body: Record<string, unknown>) {
  const { tables, errors } = workbook(Object.keys(body).length === 1 ? body.tables : undefined);
  if (errors.length) return { status: 400, body: { code: 'IMPORT_INVALID', errors } };
  const state = await siteState(db, user.site, 'SHARE');
  const validated = await validate(db, user.site, tables);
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

export async function confirmImport(db: PoolClient, user: User, previewId: string, value: unknown) {
  const state = await siteState(db, user.site, 'UPDATE');
  await ensureSessionCurrent(db, user);
  const { rows: [preview] } = await db.query<Preview>(`
    SELECT session_hash, fingerprint, base_version, counts, confirmed_ms, confirmed_version
      FROM catalog_import_preview WHERE id = $1 AND site = $2 AND actor = $3
  `, [previewId, user.site, user.member]);
  requireInput(preview, 404, 'NOT_FOUND');
  const { tables, errors } = workbook(value);
  requireInput(errors.length === 0 && hash(JSON.stringify(tables)) === preview.fingerprint, 409, 'CONFLICT');
  if (preview.confirmed_ms !== null) {
    requireInput(now() < Number(preview.confirmed_ms) + DAY_MS, 409, 'CONFLICT');
    return { status: 200, body: { counts: preview.counts, version: preview.confirmed_version } };
  }
  requireInput(preview.session_hash === user.sessionKey && preview.base_version === state.version, 409, 'CONFLICT');
  const validated = await validate(db, user.site, tables);
  if (validated.errors.length) return { status: 409, body: { code: 'CONFLICT', errors: validated.errors } };
  try {
    await insertCatalog(db, user.site, tables, validated.roles);
  } catch (error) {
    if ((error as { code?: string }).code === '23505') throw new Rejected(409, 'CONFLICT');
    throw error;
  }
  await ensureSessionCurrent(db, user);
  const version = state.version + 1;
  const counts = state.counts.map((count, index) => count + preview.counts[index]);
  await db.query('UPDATE catalog_import_state SET counts = $2, version = $3 WHERE site = $1', [user.site, counts, version]);
  await db.query('UPDATE catalog_import_preview SET confirmed_ms = $2, confirmed_version = $3 WHERE id = $1',
    [previewId, now(), version]);
  return { status: 200, body: { counts: preview.counts, version } };
}

export async function importStatus(db: PoolClient, user: User) {
  const state = await siteState(db, user.site, 'SHARE');
  await ensureSessionCurrent(db, user);
  return { status: 200, body: state };
}
