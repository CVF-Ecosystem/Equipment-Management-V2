// Sample people, vehicles and accounts, added once so the whole flow can be tried at once.
import {randomInt} from 'node:crypto';

// Accounts that can sign in. A-M, A-D, B-M and B-D come with the database; the rest are added here.
export const PEOPLE = [
  ['A', 'A-M', 'Quản lý'], ['A', 'A-D', 'Quản trị tài khoản'],
  ['A', 'A-NV11', 'Vận hành (xe XN-11, XN-12)'], ['A', 'A-NV12', 'Vận hành (xe XN-13)'],
  ['A', 'A-NV13', 'Kỹ thuật'], ['A', 'A-NV14', 'Kỹ thuật'],
  ['B', 'B-M', 'Quản lý'], ['B', 'B-D', 'Quản trị tài khoản'],
  ['B', 'B-NV11', 'Vận hành (xe XN-21)'], ['B', 'B-NV13', 'Kỹ thuật'],
];

// Easy to read and type: no letters or digits that look alike.
export function password() {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
  const group = () => Array.from({length: 4}, () => letters[randomInt(letters.length)]).join('');
  return [group(), group(), group()].join('-');
}

// Codes used by the downloadable Excel template (NV01, NV02, N01, 001, XN-02) are left free.
const SITES = {
  A: {staff: [['NV11', 'OPERATOR', 'Lái xe mẫu 11'], ['NV12', 'OPERATOR', 'Lái xe mẫu 12'],
    ['NV13', 'TECH', 'Thợ sửa mẫu 13'], ['NV14', 'TECH', 'Thợ sửa mẫu 14']],
  vehicles: [['XN-11', 'NV11'], ['XN-12', 'NV11'], ['XN-13', 'NV12']]},
  B: {staff: [['NV11', 'OPERATOR', 'Lái xe mẫu B11'], ['NV13', 'TECH', 'Thợ sửa mẫu B13']],
    vehicles: [['XN-21', 'NV11']]},
};

async function api(base, path, token, body, key) {
  const response = await fetch(base + path, {method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
    headers: {'Content-Type': 'application/json', ...(token && {Authorization: 'Bearer ' + token}),
      ...(key && {'Idempotency-Key': key})}});
  const value = await response.json();
  if (!response.ok) throw new Error(`Không tạo được dữ liệu mẫu (${path}: ${value.code ?? response.status}).`);
  return value;
}

export async function addSample(client, base, passwords) {
  await client.query('CREATE TABLE IF NOT EXISTS app_sample (done_at timestamptz NOT NULL DEFAULT clock_timestamp())');
  if ((await client.query('SELECT 1 FROM app_sample')).rowCount) return false;
  // The database's own trial accounts that the sample does not use are switched off.
  const unused = ['A', 'B'].flatMap(site => ['O', 'T', 'O2', 'T2', 'N'].map(role => `${site}-${role}`));
  await client.query('UPDATE employee SET active = false WHERE member_id = ANY($1) AND active', [unused]);
  await client.query('UPDATE member SET active = false WHERE id = ANY($1)', [unused]);
  await client.query("UPDATE equipment SET lifecycle = 'RETIRED' WHERE id = 'X'");
  for (const [site, data] of Object.entries(SITES)) {
    const signIn = async member =>
      (await api(base, '/v2/login', '', {site, username: member, password: passwords[member]})).token;
    const admin = await signIn(site + '-D'), manager = await signIn(site + '-M');
    for (const [code, role] of data.staff) await api(base, '/v2/employees/approve', admin, {code, role});
    if (!(await client.query("SELECT 1 FROM catalog_group WHERE site = $1 AND code = 'NHOM-NANG'", [site])).rowCount) {
      const tables = [
        [['NHOM-NANG', 'Xe nâng']],
        [['HH-DIEN', 'Hệ thống điện']],
        data.staff.map(([code, , name]) => [code, name]),
        data.vehicles.map(([code]) => [code, 'Xe nâng ' + code, 'NHOM-NANG']),
        data.vehicles.map(([code, holder]) => [code, holder, '2026-01-01T00:00:00Z', '2046-01-01T00:00:00Z']),
      ];
      const {previewId} = await api(base, '/v2/import/preview', manager, {tables});
      await api(base, '/v2/import/confirm', manager, {previewId, tables});
    }
    for (const [code] of data.staff) {
      const member = `${site}-${code}`;
      if (!(await client.query('SELECT 1 FROM account WHERE site = $1 AND member = $2', [site, member])).rowCount) {
        await api(base, '/v2/accounts', admin, {employee: code, username: member, password: passwords[member]});
      }
    }
    // A new install starts with the example checklist. An install that already has data is left without one.
    if ((await client.query("SELECT to_regclass('public.checklist_form') IS NOT NULL AS installed")).rows[0].installed) {
      const form = await api(base, '/v2/checklist/form', manager);
      if (!form.formVersion) {
        await api(base, `/v2/checklist/forms/${form.formId}/versions`, manager,
          {expectedVersion: 0, reason: 'Mẫu câu hỏi ban đầu', questions: form.example}, 'sample-checklist-' + site);
      }
    }
    for (const token of [admin, manager]) await api(base, '/v2/logout', token, {});
  }
  await client.query('INSERT INTO app_sample DEFAULT VALUES');
  return true;
}
