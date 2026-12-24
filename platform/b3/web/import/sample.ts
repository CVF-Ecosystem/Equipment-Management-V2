import {COLUMNS, crc32, SHEETS} from './xlsx';

// The file offered for download. Every column is formatted as text, so codes keep their leading zeros.
const examples = [
  [['N01', 'Xe nâng']],
  [['L01', 'Hệ thống điện']],
  [['NV01', 'Người mẫu 01'], ['NV02', 'Người mẫu 02']],
  [['001', 'Xe nâng 01', 'N01'], ['XN-02', 'Xe nâng 02', 'N01']],
  [['001', 'NV01', '2026-12-01T00:00:00Z', '2026-12-05T00:00:00Z'],
    ['001', 'NV02', '2026-12-05T00:00:00Z', '2026-12-10T00:00:00Z']],
];

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const SHEET_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

function worksheet(sheet: number) {
  const rows = [COLUMNS[sheet], ...examples[sheet]].map((values, r) => `<row r="${r + 1}">` + values.map((value, c) =>
    `<c r="${String.fromCharCode(65 + c)}${r + 1}" s="1" t="inlineStr"><is><t>${escape(value)}</t></is></c>`).join('') + '</row>');
  return `${HEAD}<worksheet xmlns="${MAIN}"><cols><col min="1" max="${COLUMNS[sheet].length}" width="24" style="1" customWidth="1"/></cols>`
    + `<sheetData>${rows.join('')}</sheetData></worksheet>`;
}

function parts(): [string, string][] {
  const numbers = SHEETS.map((_, i) => i + 1);
  return [
    ['[Content_Types].xml', `${HEAD}<Types xmlns="${PACKAGE}/content-types">`
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + `<Override PartName="/xl/workbook.xml" ContentType="${SHEET_TYPE}.sheet.main+xml"/>`
      + `<Override PartName="/xl/styles.xml" ContentType="${SHEET_TYPE}.styles+xml"/>`
      + numbers.map(n => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="${SHEET_TYPE}.worksheet+xml"/>`).join('')
      + '</Types>'],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">`
      + `<Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${OFFICE}"><sheets>`
      + SHEETS.map((name, i) => `<sheet name="${escape(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')
      + '</sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">`
      + numbers.map(n => `<Relationship Id="rId${n}" Type="${OFFICE}/worksheet" Target="worksheets/sheet${n}.xml"/>`).join('')
      + `<Relationship Id="rId9" Type="${OFFICE}/styles" Target="styles.xml"/></Relationships>`],
    // Number format 49 is Text.
    ['xl/styles.xml', `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>`
      + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
      + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      + '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
      + '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>'
      + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
    ...SHEETS.map((_, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, worksheet(i)]),
  ];
}

// A zip with stored members is enough for five small sheets.
export function sampleWorkbook() {
  const encoder = new TextEncoder();
  const local: Uint8Array<ArrayBuffer>[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  const header = (size: number, fields: [number, number, 2 | 4][]) => {
    const bytes = new Uint8Array(size);
    const view = new DataView(bytes.buffer);
    for (const [at, value, width] of fields) {
      if (width === 2) view.setUint16(at, value, true);
      else view.setUint32(at, value, true);
    }
    return bytes;
  };
  for (const [name, text] of parts()) {
    const title = encoder.encode(name);
    const body = encoder.encode(text);
    const crc = crc32(body);
    // Version 2.0, UTF-8 names, 1 January 1980.
    const common: [number, number, 2 | 4][] = [[0, 20, 2], [2, 0x800, 2], [8, 33, 2], [10, crc, 4],
      [14, body.length, 4], [18, body.length, 4], [22, title.length, 2]];
    const shifted = (by: number) => common.map(([at, value, width]): [number, number, 2 | 4] => [at + by, value, width]);
    const first = header(30, [[0, 0x04034b50, 4], ...shifted(4)]);
    local.push(first, title, body);
    central.push(header(46, [[0, 0x02014b50, 4], [4, 20, 2], ...shifted(6), [42, offset, 4]]), title);
    offset += first.length + title.length + body.length;
  }
  const size = central.reduce((total, part) => total + part.length, 0);
  const count = central.length / 2;
  const end = header(22, [[0, 0x06054b50, 4], [8, count, 2], [10, count, 2], [12, size, 4], [16, offset, 4]]);
  return new Blob([...local, ...central, end],
    {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
