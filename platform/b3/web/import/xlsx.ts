// Reads the five template sheets of an .xlsx in the browser, without packages. The server checks every
// cell again; this only has to read what Excel writes and refuse what must not be read.

export const SHEETS = ['Nhóm', 'Loại hư hỏng', 'Nhân viên', 'Thiết bị', 'Phân công'];
export const COLUMNS = [
  ['Mã nhóm', 'Tên nhóm'], ['Mã loại', 'Tên loại'], ['Mã người', 'Tên hiển thị'],
  ['Mã xe', 'Tên xe', 'Mã nhóm'], ['Mã xe', 'Mã người', 'Từ UTC', 'Đến UTC'],
];
const FILE_LIMIT = 512 * 1024;
const MEMBER_LIMIT = 1024 * 1024;
const TOTAL_LIMIT = 4 * 1024 * 1024;
const MEMBERS = 32;
const ROWS = 200;
const TEXT = 200;
const SHOWN = 50;

export class WorkbookError extends Error {
  constructor(readonly errors: string[]) {
    super(errors[0]);
  }
}
const refuse = (message: string): never => { throw new WorkbookError([message]); };
const damaged = () => refuse('Tệp hỏng hoặc không đúng định dạng .xlsx.');

const crcTable = Array.from({length: 256}, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
export function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

// The sizes written in the file are not trusted: output is counted while it is inflated.
async function inflate(packed: Uint8Array<ArrayBuffer>, room: number) {
  const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const {done, value} = await reader.read().catch(damaged);
    if (done) break;
    size += value.length;
    if (size > Math.min(MEMBER_LIMIT, room)) {
      await reader.cancel();
      refuse('Tệp quá lớn sau khi giải nén (mỗi phần tối đa 1 MiB, cả tệp 4 MiB).');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

async function unzip(data: Uint8Array<ArrayBuffer>) {
  const view = new DataView(data.buffer);
  const u16 = (at: number) => view.getUint16(at, true);
  const u32 = (at: number) => view.getUint32(at, true);
  let end = data.length - 22;
  while (end >= 0 && !(u32(end) === 0x06054b50 && end + 22 + u16(end + 20) === data.length)) end--;
  if (end < 0) damaged();
  const count = u16(end + 10);
  if (count > MEMBERS) refuse('Tệp có quá nhiều thành phần.');
  const members = new Map<string, Uint8Array>();
  const names = new TextDecoder();
  let total = 0;
  for (let i = 0, at = u32(end + 16); i < count; i++) {
    if (at + 46 > end || u32(at) !== 0x02014b50) damaged();
    const flags = u16(at + 8);
    const method = u16(at + 10);
    const packedSize = u32(at + 20);
    const nameLength = u16(at + 28);
    const local = u32(at + 42);
    const name = names.decode(data.subarray(at + 46, at + 46 + nameLength));
    if (flags & 1) refuse('Tệp có mật khẩu. Hãy lưu lại không đặt mật khẩu.');
    if ((method !== 0 && method !== 8) || members.has(name)) damaged();
    if (local + 30 > end || u32(local) !== 0x04034b50) damaged();
    const start = local + 30 + u16(local + 26) + u16(local + 28);
    if (start + packedSize > end) damaged();
    const packed = data.subarray(start, start + packedSize);
    const bytes = method === 8 ? await inflate(packed, TOTAL_LIMIT - total) : packed;
    total += bytes.length;
    if (bytes.length > MEMBER_LIMIT || total > TOTAL_LIMIT) refuse('Tệp quá lớn sau khi giải nén.');
    if (crc32(bytes) !== u32(at + 16)) damaged();
    members.set(name, bytes);
    at += 46 + nameLength + u16(at + 30) + u16(at + 32);
  }
  return members;
}

// Excel may write any namespace prefix, so elements are matched by local name.
const all = (node: Document | Element, name: string) => Array.from(node.getElementsByTagNameNS('*', name));
const children = (node: Element, name: string) => Array.from(node.children).filter(child => child.localName === name);
const attribute = (node: Element, name: string) =>
  Array.from(node.attributes).find(item => item.localName === name && item.namespaceURI !== null)?.value;

function xml(members: Map<string, Uint8Array>, name: string): Document {
  const bytes = members.get(name);
  if (!bytes) return damaged();
  let text = '';
  try {
    text = new TextDecoder('utf-8', {fatal: true}).decode(bytes);
  } catch {
    damaged();
  }
  // A document type could define entities that expand without limit.
  if (text.includes('<!DOCTYPE')) damaged();
  const parsed = new DOMParser().parseFromString(text, 'application/xml');
  if (parsed.getElementsByTagName('parsererror').length) damaged();
  return parsed;
}

// Plain text or formatted runs. Phonetic guides are not part of the value.
function richText(node: Element) {
  const parts = [...children(node, 't'), ...children(node, 'r').flatMap(run => children(run, 't'))];
  return parts.map(part => part.textContent ?? '').join('')
    .replace(/_x([0-9A-Fa-f]{4})_/g, (_, code) => String.fromCharCode(parseInt(code, 16)));
}

function refuseUnsafe(members: Map<string, Uint8Array>) {
  const names = [...members.keys()];
  const types = new TextDecoder().decode(members.get('[Content_Types].xml') ?? new Uint8Array());
  if (names.some(name => /vbaProject|vbaData|macrosheets|activeX|embeddings\//i.test(name)) || /macroEnabled|vbaProject/i.test(types)) {
    refuse('Tệp có macro. Hãy lưu dưới dạng .xlsx thường.');
  }
  const linked = names.some(name => /externalLink|connections\.xml|queryTable/i.test(name))
    || names.filter(name => name.endsWith('.rels'))
      .some(name => all(xml(members, name), 'Relationship').some(item => item.getAttribute('TargetMode') === 'External'));
  if (linked) refuse('Tệp có liên kết ngoài. Hãy xóa liên kết rồi lưu lại.');
}

// Sheet names with the part that holds each of them.
function sheetParts(members: Map<string, Uint8Array>) {
  const targets = new Map(all(xml(members, 'xl/_rels/workbook.xml.rels'), 'Relationship')
    .map(item => [item.getAttribute('Id'), item.getAttribute('Target') ?? '']));
  const parts = new Map<string, string>();
  const sheets = all(xml(members, 'xl/workbook.xml'), 'sheet');
  for (const sheet of sheets) {
    const target = targets.get(attribute(sheet, 'id') ?? '') ?? '';
    parts.set(sheet.getAttribute('name') ?? '', target.startsWith('/') ? target.slice(1) : 'xl/' + target);
  }
  if (sheets.length !== SHEETS.length || !SHEETS.every(name => parts.has(name))) {
    refuse('Cần đúng 5 bảng: ' + SHEETS.join(', ') + '.');
  }
  return parts;
}

type Cell = {value: string} | {problem: string};

// Checked here once per text: a small file can point thousands of cells at one huge shared text.
function text(value: string): Cell {
  return value.length > 2 * TEXT || [...value].length > TEXT ? {problem: `Ô dài quá ${TEXT} ký tự`} : {value};
}

function readCell(cell: Element, shared: Cell[]): Cell | undefined {
  if (children(cell, 'f').length) return {problem: 'Không nhận công thức'};
  const type = cell.getAttribute('t') ?? 'n';
  if (type === 'inlineStr') {
    const inline = children(cell, 'is')[0];
    return inline && text(richText(inline));
  }
  const value = children(cell, 'v')[0]?.textContent;
  if (value == null) return undefined;
  if (type === 's') return (/^\d+$/.test(value) ? shared[Number(value)] : undefined) ?? damaged();
  if (type === 'str') return text(value);
  if (type === 'n' || type === 'd') {
    return {problem: 'Ô đang là số hoặc ngày. Đặt định dạng Văn bản rồi nhập lại để không mất số 0 đầu'};
  }
  return {problem: 'Ô cần là chữ'};
}

const columnNumber = (letters: string) =>
  [...letters].reduce((total, letter) => total * 26 + letter.charCodeAt(0) - 64, 0) - 1;
const columnName = (index: number): string =>
  (index >= 26 ? columnName(Math.floor(index / 26) - 1) : '') + String.fromCharCode(65 + index % 26);

// Rows by their number in Excel, holding only the cells that have something in them.
function sheetRows(document: Document, shared: Cell[]) {
  const rows = new Map<number, Map<number, Cell>>();
  let number = 0;
  for (const row of all(document, 'row')) {
    // Rows and cells out of order would silently replace each other.
    const next = Number(row.getAttribute('r') ?? number + 1);
    if (!(Number.isInteger(next) && next > number)) damaged();
    number = next;
    let column = -1;
    const cells = new Map<number, Cell>();
    for (const element of children(row, 'c')) {
      const address = element.getAttribute('r');
      const place = address?.match(/^([A-Z]{1,3})([1-9]\d*)$/);
      const found = place ? columnNumber(place[1]) : column + 1;
      if (found <= column || (address !== null && Number(place?.[2]) !== number)) damaged();
      column = found;
      const cell = readCell(element, shared);
      if (cell && !('value' in cell && !cell.value.trim())) cells.set(column, cell);
    }
    if (cells.size) rows.set(number, cells);
  }
  return rows;
}

function table(sheet: number, rows: Map<number, Map<number, Cell>>, errors: string[]) {
  const width = COLUMNS[sheet].length;
  const report = (row: number, column: number, reason: string) =>
    errors.push(`${SHEETS[sheet]} · dòng ${row} · ${columnName(column)}${row} · ${reason}`);
  const header = rows.get(1);
  if (!COLUMNS[sheet].every((title, i) => {
    const cell = header?.get(i);
    return cell && 'value' in cell && cell.value.trim() === title;
  }) || header!.size !== width) {
    errors.push(`${SHEETS[sheet]} · dòng 1 · Tiêu đề phải là: ${COLUMNS[sheet].join(', ')}`);
    return [];
  }
  const last = Math.max(1, ...rows.keys());
  if (last - 1 > ROWS) {
    errors.push(`${SHEETS[sheet]} · Tối đa ${ROWS} dòng dữ liệu (dòng cuối đang là ${last})`);
    return [];
  }
  const data: string[][] = [];
  for (let number = 2; number <= last; number++) {
    const cells = rows.get(number);
    if (!cells) {
      errors.push(`${SHEETS[sheet]} · dòng ${number} · Dòng trống ở giữa bảng`);
      continue;
    }
    for (const column of cells.keys()) {
      if (column >= width) report(number, column, 'Ô nằm ngoài các cột của mẫu');
    }
    data.push(COLUMNS[sheet].map((_, column) => {
      const cell = cells.get(column);
      if (!cell) report(number, column, 'Ô trống');
      else if ('problem' in cell) report(number, column, cell.problem);
      return cell && 'value' in cell ? cell.value : '';
    }));
  }
  return data;
}

export async function readWorkbook(file: File): Promise<string[][][]> {
  if (/\.(xlsm|xltm|xlsb)$/i.test(file.name)) refuse('Tệp có macro. Hãy lưu dưới dạng .xlsx thường.');
  if (file.size > FILE_LIMIT) refuse('Tệp vượt 512 KiB.');
  const members = await unzip(new Uint8Array(await file.arrayBuffer()));
  refuseUnsafe(members);
  const parts = sheetParts(members);
  const shared = members.has('xl/sharedStrings.xml')
    ? all(xml(members, 'xl/sharedStrings.xml'), 'si').map(item => text(richText(item))) : [];
  const errors: string[] = [];
  const tables = SHEETS.map((name, sheet) => table(sheet, sheetRows(xml(members, parts.get(name)!), shared), errors));
  if (errors.length) {
    const rest = errors.length - SHOWN;
    throw new WorkbookError(rest > 0 ? [...errors.slice(0, SHOWN), `Còn ${rest} lỗi khác.`] : errors);
  }
  return tables;
}
