// Pure calculation over pre-authorized source records. No persistence or access decisions.
export type Scope = { site: string; asset: string };
export type Reading = Scope & {
  id: string; at: string; value: string; valid: boolean; replaced?: boolean;
};
export type Resolution = { snapshot: string; select: string | null; reason: string };
type Point = { id: string; ms: number; day: string; milli: number; replaced: boolean };
type Hold = 'CONFLICT' | 'DECREASE' | 'REPLACED';
type Period = {
  start: Point | null; end: Point | null; day: string;
  hours: string | null; reason: Hold | 'MISSING_START' | null; over25: boolean;
};

function requireValue(ok: unknown, message: string): asserts ok {
  if (!ok) throw new RangeError(message);
}

function millis(at: string) {
  const m = typeof at === 'string' &&
    /^(\d{4}-\d\d-\d\d)T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(Z|[+-](?:0\d|1[0-3]):[0-5]\d|[+-]14:00)$/.exec(at);
  requireValue(m, 'timestamp');
  const date = new Date(m[1] + 'T00:00:00Z');
  requireValue(Number.isFinite(+date) && date.toISOString().slice(0, 10) === m[1], 'calendar');
  return Date.parse(at);
}

function milliHours(value: string) {
  requireValue(typeof value === 'string' && /^(0|[1-9]\d{0,12})\.\d{3}$/.test(value), 'hours');
  const n = Number(value.replace('.', ''));
  requireValue(Number.isSafeInteger(n), 'overflow');
  return n;
}

function formatHours(n: number) {
  return Math.floor(n / 1000) + '.' + String(n % 1000).padStart(3, '0');
}

const local = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', hourCycle: 'h23',
});

// W03. Vietnam has been seven hours ahead of UTC without a change since 1975. From 1976 the day and hour come
// from that offset, because asking Intl for each of thousands of readings took most of the time of a write.
const FIXED_FROM = Date.parse('1976-01-01T00:00:00Z');
const FIXED_UNTIL = Date.parse('9999-01-01T00:00:00Z');

function localTime(ms: number) {
  if (ms >= FIXED_FROM && ms < FIXED_UNTIL) {
    const text = new Date(ms + 25_200_000).toISOString();
    return { day: text.slice(0, 10), hour: Number(text.slice(11, 13)) };
  }
  const fields = Object.fromEntries(local.formatToParts(ms).map(p => [p.type, p.value]));
  return { day: [fields.year, fields.month, fields.day].join('-'), hour: Number(fields.hour) };
}

export function calculate(scope: Scope, readings: readonly Reading[], decisions: readonly Resolution[] = []) {
  const {site, asset} = scope;
  const hasId = (s: string) => typeof s === 'string' && s.trim().length > 0;
  requireValue(hasId(site) && hasId(asset), 'scope');
  const ids = new Set<string>();
  const groups = new Map<number, Point[]>();
  let earlyMark = Infinity;
  for (const r of readings) {
    if (r.site !== site || r.asset !== asset) continue;
    requireValue(hasId(r.id) && !ids.has(r.id), 'reading id');
    ids.add(r.id);
    requireValue(typeof r.valid === 'boolean' &&
      (r.replaced === undefined || typeof r.replaced === 'boolean'), 'flags');
    const ms = millis(r.at);
    const milli = milliHours(r.value);
    const {day, hour} = localTime(ms);
    if (!r.valid) continue;
    if (hour < 6) {
      // Before 06:00 a reading is no daily point, but the replacement it reports still counts.
      if (r.replaced) earlyMark = Math.min(earlyMark, ms);
      continue;
    }
    const group = groups.get(ms) ?? [];
    group.push({id:r.id, ms, day, milli, replaced:r.replaced === true});
    groups.set(ms, group);
  }

  const pending = new Map<string, Resolution>();
  for (const d of decisions) {
    requireValue(hasId(d.reason) && !pending.has(d.snapshot), 'resolution');
    pending.set(d.snapshot, d);
  }
  const conflicts: {day:string; snapshot:string; ids:string[]; resolved:boolean}[] = [];
  const periods: Period[] = [];
  let previous: Point | null = null;
  let meterHold: Exclude<Hold, 'CONFLICT'> | null = null;
  for (const ms of [...groups.keys()].sort((a,b) => a-b)) {
    const group = groups.get(ms)!;
    group.sort((a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    const {day} = group[0];
    if (earlyMark < ms) meterHold = 'REPLACED';
    let point: Point | null = group[0];
    if (group.some(p => p.milli !== group[0].milli)) {
      // Bind the choice to the complete group, independent of arrival order.
      const snapshot = JSON.stringify([site, asset, ms, group.map(p => [p.id,p.milli,p.replaced])]);
      const d = pending.get(snapshot);
      conflicts.push({day, snapshot, ids:group.map(p => p.id), resolved:!!d});
      if (d) {
        pending.delete(snapshot);
        if (d.select === null) continue;
        const selected = group.find(p => p.id === d.select);
        requireValue(selected, 'candidate');
        point = selected;
      } else point = null;
    } else if (group.some(p => p.replaced)) {
      point = {...point, replaced:true};
    }
    // A replacement in a later, unresolved group still blocks subsequent days.
    if (point ? point.replaced : group.some(p => p.replaced)) meterHold = 'REPLACED';
    if (periods.at(-1)?.day === day) continue;
    if (!meterHold && previous && point && point.milli < previous.milli) meterHold = 'DECREASE';
    // A disputed daily point affects only intervals that need it as an endpoint.
    const disputed = !point || (!previous && periods.length > 0);
    const hold: Hold | null = meterHold ?? (disputed ? 'CONFLICT' : null);
    const diff = !hold && previous && point ? point.milli - previous.milli : null;
    periods.push({start:previous, end:point, day, hours:diff === null ? null : formatHours(diff),
      reason:hold ?? (previous ? null : 'MISSING_START'), over25:diff !== null && diff > 25000});
    previous = point;
  }
  requireValue(pending.size === 0, 'stale resolution');
  return {periods, conflicts};
}

// Compare two adjacent periods only. Never merge mismatched approved and live boundaries.
type Segment = Scope & { start:string; end:string; hours:string | null };
export function pairTotal(left:Segment, right:Segment) {
  requireValue(left.site === right.site && left.asset === right.asset &&
    [left.site,left.asset,left.start,left.end,right.start,right.end].every(
      id => typeof id === 'string' && id.trim().length > 0), 'scope');
  requireValue(left.start !== left.end && right.start !== right.end && left.start !== right.end, 'segment');
  if (left.end !== right.start || left.hours === null || right.hours === null)
    return {verifiedTotal:null, needsReconciliation:true};
  const sum = milliHours(left.hours) + milliHours(right.hours);
  requireValue(Number.isSafeInteger(sum), 'overflow');
  return {verifiedTotal:formatHours(sum), needsReconciliation:false};
}
