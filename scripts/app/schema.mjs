// Applies the database files once, in order, and records each one in app_schema.
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

// [file, whether it carries its own BEGIN and COMMIT]. New files go at the end.
export const FILES = [
  ['schema.sql', false], ['worker.sql', false], ['b5.sql', true], ['catalog.sql', true], ['import.sql', true],
  ['life.sql', true], ['journal.sql', true], ['plan.sql', true], ['cycle.sql', true], ['batch.sql', true],
  ['offline.sql', false], ['usable.sql', true], ['usable_cycle.sql', true], ['input.sql', true],
  ['checklist.sql', true],
];
const LOCK = 7_240_316;
export class SchemaError extends Error {}

// The same text with comments and quoted parts blanked, so a BEGIN or ; inside them is not read as a command.
function bare(sql) {
  const blank = text => text.replace(/[^\n]/g, ' ');
  let out = '', i = 0;
  while (i < sql.length) {
    const rest = sql.slice(i);
    let found = /^--[^\n]*/.exec(rest)?.[0]
      ?? /^(?<![A-Za-z0-9_])[Ee]'(?:\\[\s\S]|''|[^'\\])*'/.exec(rest)?.[0]
      ?? /^'(?:''|[^'])*'/.exec(rest)?.[0]
      ?? /^"(?:""|[^"])*"/.exec(rest)?.[0];
    const dollar = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(rest)?.[0];
    if (!found && dollar) {
      const end = rest.indexOf(dollar, dollar.length);
      if (end < 0) throw new SchemaError('Unclosed quote');
      found = rest.slice(0, end + dollar.length);
    }
    if (!found && rest.startsWith('/*')) {
      let depth = 0, j = 0;
      do {
        if (rest.startsWith('/*', j)) { depth++; j += 2; }
        else if (rest.startsWith('*/', j)) { depth--; j += 2; }
        else j++;
      } while (depth && j < rest.length);
      if (depth) throw new SchemaError('Unclosed comment');
      found = rest.slice(0, j);
    }
    if (!found && /^['"]/.test(rest)) throw new SchemaError('Unclosed quote');
    if (found) { out += blank(found); i += found.length; }
    else out += sql[i++];
  }
  return out;
}

// The statements of a file without its own BEGIN and COMMIT, so that the ledger row can join them in one
// transaction. Anything other than exactly the expected wrapper is refused.
export function unwrap(sql, wrapped, file) {
  const masked = bare(sql), statements = [];
  let start = 0;
  for (const part of masked.split(';')) {
    if (part.trim()) statements.push({text: part.trim().toUpperCase(), start, end: start + part.length});
    start += part.length + 1;
  }
  const control = statements.filter(s => /^(BEGIN|COMMIT|ROLLBACK|END|ABORT|START|SAVEPOINT|RELEASE|PREPARE\s+TRANSACTION)\b/.test(s.text));
  const first = statements[0], last = statements.at(-1);
  const expected = !wrapped ? control.length === 0 : statements.length > 2 && control.length === 2
    && control[0] === first && control[1] === last && first.text === 'BEGIN' && last.text === 'COMMIT';
  if (!expected) throw new SchemaError(`Tệp ${file} không có đúng cặp BEGIN và COMMIT như danh sách ghi. Không áp dụng.`);
  return wrapped ? sql.slice(first.end + 1, last.start) : sql;
}

// Line endings are made the same first, so Windows and Linux checkouts give the same fingerprint.
export async function load(directory, files = FILES) {
  return Promise.all(files.map(async ([file, wrapped], index) => {
    const text = await readFile(join(directory, file), 'utf8').catch(() => {
      throw new SchemaError(`Không đọc được tệp cơ sở dữ liệu ${file}. Hãy lấy lại đủ mã nguồn. Không áp dụng gì thêm.`);
    });
    const sql = text.replace(/\r\n/g, '\n');
    return {position: index + 1, file, sha256: createHash('sha256').update(sql).digest('hex'),
      body: unwrap(sql, wrapped, file)};
  }));
}

// Returns the names of the files applied by this run.
export async function migrate(client, directory, files = FILES) {
  const plan = await load(directory, files);
  // Held until the connection ends or the work is done: a second run waits, then finds nothing left.
  await client.query('SELECT pg_advisory_lock($1)', [LOCK]);
  try {
    const found = (await client.query("SELECT to_regclass('app_schema') AS ledger, to_regclass('member') AS data")).rows[0];
    if (!found.ledger && found.data) {
      throw new SchemaError('Cơ sở dữ liệu này đã có dữ liệu nhưng không có sổ phiên bản, nên không biết đã cài tới đâu. Không thay đổi gì.');
    }
    await client.query(`CREATE TABLE IF NOT EXISTS app_schema (position integer PRIMARY KEY, file text NOT NULL UNIQUE,
      sha256 text NOT NULL, applied_at timestamptz NOT NULL DEFAULT clock_timestamp())`);
    const {rows} = await client.query('SELECT position, file, sha256 FROM app_schema ORDER BY position');
    // Every applied file is checked before anything new is applied.
    rows.forEach((row, index) => {
      const item = plan[index];
      if (!item || row.position !== item.position || row.file !== item.file) {
        throw new SchemaError(`Sổ phiên bản có tệp ${row.file} ở vị trí ${row.position}, không khớp danh sách của ứng dụng này. Không áp dụng gì thêm.`);
      }
      if (row.sha256 !== item.sha256) {
        throw new SchemaError(`Tệp ${row.file} đã áp dụng nhưng nội dung đã bị sửa. Hãy trả lại nội dung cũ và đưa thay đổi vào một tệp mới. Không áp dụng gì thêm.`);
      }
    });
    const added = plan.slice(rows.length);
    for (const item of added) {
      await client.query('BEGIN');
      try {
        const before = (await client.query('SELECT pg_current_xact_id()::text AS id')).rows[0].id;
        await client.query(item.body);
        const after = (await client.query('SELECT pg_current_xact_id()::text AS id')).rows[0].id;
        if (after !== before) throw new Error('the file ended the transaction');
        await client.query('INSERT INTO app_schema(position, file, sha256) VALUES ($1, $2, $3)',
          [item.position, item.file, item.sha256]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw new SchemaError(`Không áp dụng được tệp ${item.file}: ${error.message}. Chưa ghi gì của tệp này.`);
      }
    }
    return added.map(item => item.file);
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK]).catch(() => {});
  }
}
