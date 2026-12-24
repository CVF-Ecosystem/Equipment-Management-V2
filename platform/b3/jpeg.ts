import { Rejected, requireInput } from './http';

// Accepts a sequential (baseline) Huffman JPEG and returns it without metadata. Every segment has to be
// exactly as long as its contents and the scans have to hold exactly the pixels of the header, so there
// is no room for a second file. Progressive JPEG is refused: browsers do not produce it from a canvas.

const MAX_SIDE = 1600;

type Table = { counts: Buffer; symbols: Buffer };
type Component = { h: number; v: number; quant: number; scanned: boolean };
type Frame = { width: number; height: number; components: Map<number, Component> };
type Tables = { quant: Set<number>; huffman: Map<number, Table>; restart: number };

function valid(ok: unknown): asserts ok {
  requireInput(ok, 415, 'TYPE');
}

// Orientation from an Exif block, or 1 when it cannot be read. Stripping the block would turn the picture.
function orientation(segment: Buffer) {
  if (segment.toString('latin1', 0, 6) !== 'Exif\0\0') return 1;
  const tiff = segment.subarray(6);
  const order = tiff.toString('latin1', 0, 2);
  if (tiff.length < 8 || (order !== 'II' && order !== 'MM')) return 1;
  const short = (at: number) => order === 'II' ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at);
  const start = order === 'II' ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
  if (start + 2 > tiff.length) return 1;
  for (let i = 0, at = start + 2; i < short(start) && at + 12 <= tiff.length; i++, at += 12) {
    if (short(at) === 0x0112) return short(at + 8);
  }
  return 1;
}

function quantTables(body: Buffer, tables: Tables) {
  valid(body.length > 0);
  for (let at = 0; at < body.length;) {
    const precision = body[at] >> 4;
    const slot = body[at] & 15;
    valid(precision <= 1 && slot <= 3 && !tables.quant.has(slot));
    tables.quant.add(slot);
    at += 1 + 64 * (precision + 1);
    valid(at <= body.length);
  }
}

function huffmanTables(body: Buffer, tables: Tables) {
  valid(body.length > 0);
  for (let at = 0; at < body.length;) {
    const slot = body[at];
    // High nibble: DC or AC. Low nibble: table number.
    valid((slot & 0xee) === 0 && !tables.huffman.has(slot) && at + 17 <= body.length);
    const counts = body.subarray(at + 1, at + 17);
    const total = counts.reduce((sum, count) => sum + count, 0);
    valid(total <= 256 && at + 17 + total <= body.length);
    tables.huffman.set(slot, { counts, symbols: body.subarray(at + 17, at + 17 + total) });
    at += 17 + total;
  }
}

function frameHeader(body: Buffer): Frame {
  valid(body.length >= 9 && body[0] === 8);
  const height = body.readUInt16BE(1);
  const width = body.readUInt16BE(3);
  const count = body[5];
  valid((count === 1 || count === 3) && body.length === 6 + 3 * count && width > 0 && height > 0);
  requireInput(width <= MAX_SIDE && height <= MAX_SIDE, 413, 'SIZE');
  const components = new Map<number, Component>();
  for (let at = 6; at < body.length; at += 3) {
    const h = body[at + 1] >> 4;
    const v = body[at + 1] & 15;
    valid(h >= 1 && h <= 4 && v >= 1 && v <= 4 && !components.has(body[at]));
    components.set(body[at], { h, v, quant: body[at + 2], scanned: false });
  }
  return { width, height, components };
}

// Splits the coded data that starts at `from` into restart intervals, without the stuffing bytes.
function scanData(data: Buffer, from: number) {
  const plain = Buffer.allocUnsafe(data.length - from);
  const intervals: Buffer[] = [];
  let at = from;
  let length = 0;
  let start = 0;
  for (;;) {
    valid(at + 1 < data.length);
    const byte = data[at];
    const next = data[at + 1];
    if (byte !== 0xff) {
      plain[length++] = byte;
      at += 1;
    } else if (next === 0) {
      plain[length++] = 0xff;
      at += 2;
    } else if (next >= 0xd0 && next <= 0xd7) {
      valid(next === 0xd0 + (intervals.length % 8));
      intervals.push(plain.subarray(start, length));
      start = length;
      at += 2;
    } else {
      intervals.push(plain.subarray(start, length));
      return { intervals, end: at };
    }
  }
}

// Walks the Huffman codes of `units` minimum coded units and requires the bytes to end there.
function walk(bytes: Buffer, units: number, blocks: [Table, Table][]) {
  const size = bytes.length * 8;
  let bit = 0;
  const symbol = ({ counts, symbols }: Table) => {
    for (let length = 0, code = 0, first = 0, index = 0; length < 16; length++) {
      valid(bit < size);
      code |= (bytes[bit >> 3] >> (7 - (bit & 7))) & 1;
      bit++;
      if (code - first < counts[length]) return symbols[index + code - first];
      index += counts[length];
      first = (first + counts[length]) << 1;
      code <<= 1;
    }
    throw new Rejected(415, 'TYPE');
  };
  const skip = (count: number) => {
    bit += count;
    valid(bit <= size);
  };
  for (let unit = 0; unit < units; unit++) {
    for (const [dc, ac] of blocks) {
      const magnitude = symbol(dc);
      valid(magnitude <= 11);
      skip(magnitude);
      for (let k = 1; k < 64;) {
        const value = symbol(ac);
        const run = value >> 4;
        const extra = value & 15;
        if (extra === 0) {
          if (run !== 15) {
            valid(run === 0);
            break;
          }
          k += 16;
          continue;
        }
        k += run;
        valid(k < 64);
        skip(extra);
        k++;
      }
    }
  }
  valid(Math.ceil(bit / 8) === bytes.length);
}

function scan(header: Buffer, frame: Frame, tables: Tables, intervals: Buffer[]) {
  const count = header[0];
  valid(count >= 1 && count <= frame.components.size && header.length === 4 + 2 * count);
  // A sequential scan always covers all 64 coefficients in one pass.
  valid(header[1 + 2 * count] === 0 && header[2 + 2 * count] === 63 && header[3 + 2 * count] === 0);
  const all = [...frame.components.values()];
  const hMax = Math.max(...all.map(({ h }) => h));
  const vMax = Math.max(...all.map(({ v }) => v));
  const blocks: [Table, Table][] = [];
  let units = Math.ceil(frame.width / (8 * hMax)) * Math.ceil(frame.height / (8 * vMax));
  for (let i = 0; i < count; i++) {
    const component = frame.components.get(header[1 + 2 * i]);
    const dc = tables.huffman.get(header[2 + 2 * i] >> 4);
    const ac = tables.huffman.get(0x10 | (header[2 + 2 * i] & 15));
    valid(component && !component.scanned && tables.quant.has(component.quant) && dc && ac);
    component.scanned = true;
    // A scan of one component is counted in its own blocks, without padding to the sampling grid.
    const repeat = count === 1 ? 1 : component.h * component.v;
    if (count === 1) {
      units = Math.ceil(Math.ceil(frame.width * component.h / hMax) / 8)
        * Math.ceil(Math.ceil(frame.height * component.v / vMax) / 8);
    }
    for (let block = 0; block < repeat; block++) blocks.push([dc, ac]);
  }
  // The standard allows ten blocks per unit. Browsers cannot show a picture with more.
  valid(blocks.length <= 10);
  const per = tables.restart || units;
  valid(intervals.length === Math.ceil(units / per));
  intervals.forEach((bytes, index) => walk(bytes, Math.min(per, units - index * per), blocks));
}

export function cleanJpeg(data: Buffer) {
  valid(data[0] === 0xff && data[1] === 0xd8);
  const tables: Tables = { quant: new Set(), huffman: new Map(), restart: 0 };
  const kept: Buffer[] = [data.subarray(0, 2)];
  let frame: Frame | undefined;
  for (let at = 2; ;) {
    valid(data[at] === 0xff);
    while (data[at + 1] === 0xff) at++;
    const marker = data[at + 1];
    if (marker === 0xd9) {
      valid(at + 2 === data.length && frame && [...frame.components.values()].every(({ scanned }) => scanned));
      kept.push(data.subarray(at, at + 2));
      return Buffer.concat(kept);
    }
    valid(at + 4 <= data.length);
    const length = data.readUInt16BE(at + 2);
    let end = at + 2 + length;
    valid(length >= 2 && end <= data.length);
    const body = data.subarray(at + 4, end);
    if ((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe) {
      if (marker === 0xe1) requireInput(orientation(body) <= 1, 415, 'ORIENTATION');
      at = end;
      continue;
    }
    if (marker === 0xdb) quantTables(body, tables);
    else if (marker === 0xc4) huffmanTables(body, tables);
    else if (marker === 0xc0 || marker === 0xc1) {
      valid(!frame);
      frame = frameHeader(body);
    } else if (marker === 0xdd) {
      valid(body.length === 2);
      tables.restart = body.readUInt16BE(0);
    } else {
      valid(marker === 0xda && frame && body.length > 0);
      const coded = scanData(data, end);
      scan(body, frame, tables, coded.intervals);
      end = coded.end;
    }
    kept.push(data.subarray(at, end));
    at = end;
  }
}
