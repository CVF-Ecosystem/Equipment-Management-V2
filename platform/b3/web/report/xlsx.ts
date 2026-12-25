// X05. Writes the report on screen as an .xlsx in the browser, without packages. Every text is a text cell of
// the Text format, never a formula; numbers, days and times are cells of their own kind. No macro, no link.
import type {Report} from '../../report-answer';
import {crc32} from '../import/xlsx';
import {information, tables, type Cell, type Table} from './tables';

export const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// Characters XML cannot hold become U+FFFD. Excel reads _x0041_ in a text as the character it names, so the
// underscore that would start one is itself written that way.
export const escaped = (text: string) => text
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g,
    '\ufffd')
  .replace(/_(?=x[0-9A-Fa-f]{4}_)/g, '_x005F_')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\r/g, '&#13;');

// Styles, by their place in cellXfs below.
const TEXT = 1, HEADER = 2, NUMBER = {0: 3, 2: 4, 3: 5}, TIME = 6, DAY = 7;
const DAY_MS = 86_400_000;
// Excel's day 0, so that 1 January 1970 is day 25569. Its calendar is only right from 1 March 1900 on.
const EPOCH = 25_569, FIRST_RIGHT = 61;

const column = (index: number): string =>
  (index >= 26 ? column(Math.floor(index / 26) - 1) : '') + String.fromCharCode(65 + index % 26);

const text = (at: string, value: string, style: number) =>
  `<c r="${at}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escaped(value)}</t></is></c>`;
const number = (at: string, value: number, style: number) => `<c r="${at}" s="${style}"><v>${value}</v></c>`;

function cell(at: string, value: Cell) {
  if (typeof value === 'string') return text(at, value, TEXT);
  if ('number' in value) return number(at, value.number, NUMBER[value.digits]);
  // Vietnam's clock. Parts of a second are dropped, so 23:59:59.999 cannot turn into the next day.
  const serial = 'time' in value ? Math.floor((value.time + 7 * 3_600_000) / 1000) / 86_400 + EPOCH
    : Date.parse(value.day + 'T00:00:00Z') / DAY_MS + EPOCH;
  if (serial >= FIRST_RIGHT) return number(at, serial, 'time' in value ? TIME : DAY);
  return text(at, 'time' in value ? new Date(value.time + 7 * 3_600_000).toISOString().slice(0, 19).replace('T', ' ')
    : value.day.split('-').reverse().join('/'), TEXT);
}

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELATIONS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006/relationships';
const declared = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

function sheet(table: Table) {
  const rows = table.rows.length ? table.rows : [[table.empty]];
  const lines = [`<row r="1">${table.columns.map(([label], i) => text(column(i) + 1, label, HEADER)).join('')}</row>`];
  rows.forEach((row, index) => {
    lines.push(`<row r="${index + 2}">${row.map((value, i) => cell(column(i) + (index + 2), value)).join('')}</row>`);
  });
  return `${declared}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0">` +
    '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    '<sheetFormatPr defaultRowHeight="15"/><cols>' + table.columns.map(([, width], i) =>
      `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join('') +
    `</cols><sheetData>${lines.join('')}</sheetData></worksheet>`;
}

const format = (id: number, extra = '') => `<xf numFmtId="${id}" fontId="0" fillId="0" borderId="0" xfId="0" ` +
  `applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"${extra}/></xf>`;
const styles = `${declared}<styleSheet xmlns="${MAIN}"><numFmts count="3">` +
  '<numFmt numFmtId="164" formatCode="#,##0.000"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy hh:mm:ss"/>' +
  '<numFmt numFmtId="166" formatCode="dd/mm/yyyy"/></numFmts>' +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8">' +
  format(0) + format(49, ' wrapText="1"') +
  '<xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyAlignment="1">' +
  '<alignment vertical="top" wrapText="1"/></xf>' + [3, 4, 164, 165, 166].map(id => format(id)).join('') +
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

function parts(sheets: Table[]): [string, string][] {
  const type = (part: string, kind: string) =>
    `<Override PartName="/${part}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${kind}+xml"/>`;
  const relation = (id: number, kind: string, target: string) =>
    `<Relationship Id="rId${id}" Type="${RELATIONS}/${kind}" Target="${target}"/>`;
  return [
    ['[Content_Types].xml', `${declared}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' + type('xl/workbook.xml', 'sheet.main') +
      type('xl/styles.xml', 'styles') +
      sheets.map((_, i) => type(`xl/worksheets/sheet${i + 1}.xml`, 'worksheet')).join('') + '</Types>'],
    ['_rels/.rels', `${declared}<Relationships xmlns="${PACKAGE}">` +
      relation(1, 'officeDocument', 'xl/workbook.xml') + '</Relationships>'],
    ['xl/workbook.xml', `${declared}<workbook xmlns="${MAIN}" xmlns:r="${RELATIONS}"><sheets>` + sheets.map((item, i) =>
      `<sheet name="${escaped(item.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', `${declared}<Relationships xmlns="${PACKAGE}">` +
      sheets.map((_, i) => relation(i + 1, 'worksheet', `worksheets/sheet${i + 1}.xml`)).join('') +
      relation(sheets.length + 1, 'styles', 'styles.xml') + '</Relationships>'],
    ['xl/styles.xml', styles],
    ...sheets.map((item, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, sheet(item)]),
  ];
}

// A zip archive with the compression the browser has.
async function zip(files: [string, string][]) {
  const encoder = new TextEncoder();
  const body: Uint8Array<ArrayBuffer>[] = [], directory: Uint8Array<ArrayBuffer>[] = [];
  let at = 0;
  // A record of little-endian fields, each [value, bytes].
  const record = (...fields: [number, 2 | 4][]) => {
    const bytes = new Uint8Array(fields.reduce((size, [, width]) => size + width, 0));
    const view = new DataView(bytes.buffer);
    let place = 0;
    for (const [value, width] of fields) {
      if (width === 2) view.setUint16(place, value, true);
      else view.setUint32(place, value, true);
      place += width;
    }
    return bytes;
  };
  for (const [name, content] of files) {
    const label = encoder.encode(name), bytes = encoder.encode(content);
    const packed = new Uint8Array(await new Response(new Blob([bytes]).stream()
      .pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    // Version 2.0, names in UTF-8, deflate, 1 January 1980.
    const common: [number, 2 | 4][] = [[20, 2], [0x800, 2], [8, 2], [0, 2], [0x21, 2], [crc32(bytes), 4],
      [packed.length, 4], [bytes.length, 4], [label.length, 2], [0, 2]];
    const local = record([0x04034b50, 4], ...common);
    directory.push(record([0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), label);
    body.push(local, label, packed);
    at += local.length + label.length + packed.length;
  }
  const size = directory.reduce((total, part) => total + part.length, 0);
  const end = record([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [at, 4], [0, 2]);
  return new Uint8Array(await new Blob([...body, ...directory, end]).arrayBuffer());
}

// The information sheet and one sheet for each report on screen.
export const workbook = (report: Report) => zip(parts([information(report), ...tables(report)]));

// Only letters without marks, digits and dashes.
const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export function fileName(report: Report) {
  const vehicle = report.vehicles.find(item => item.id === report.equipment);
  return ['bao-cao', plain(report.site), report.from, report.through, vehicle && (plain(vehicle.code) || 'xe')]
    .filter(Boolean).join('-') + '.xlsx';
}
