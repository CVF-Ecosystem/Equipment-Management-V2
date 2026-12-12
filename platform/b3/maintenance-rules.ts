// B6-C2 J05/J06. Input is already scoped to the permitted site and reporting period.
type Instant = string | number | null;
export type Extension = {
  ticket: string;
  id: string | null;
  recorded: Instant;
  previous: Instant;
  due: Instant;
  sequence: string | number | null;
  reason: string;
};

function dateOnly(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const ms = Date.parse(day + 'T00:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10) === day;
}

function timestamp(value: Instant): number | null {
  if (typeof value === 'number') return Number.isSafeInteger(value) && Math.abs(value) <= 8640000000000000 ? value : null;
  if (typeof value !== 'string' || !dateOnly(value.slice(0,10))) return null;
  if (!/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value)) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function rank(value: Extension['sequence']) {
  const n = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : null;
}

export function resolveDeadline(ticket: string, original: Instant, rows: readonly Extension[]) {
  const history: Extension[] = [];
  const byId = new Map<string, Set<string>>();
  let review = false;
  let latest = -Infinity;
  let candidates: Extension[] = [];
  for (const row of rows) {
    if (row.ticket !== ticket) continue;
    const recorded = timestamp(row.recorded);
    const due = timestamp(row.due);
    if (!row.id?.trim() || recorded === null || due === null) review = true;
    if (row.id?.trim()) {
      const key = JSON.stringify([recorded ?? row.recorded, timestamp(row.previous) ?? row.previous,
        due ?? row.due, rank(row.sequence) ?? row.sequence, row.reason]);
      const seen = byId.get(row.id) ?? new Set<string>();
      if (seen.has(key)) continue;
      if (seen.size) review = true;
      seen.add(key);
      byId.set(row.id, seen);
    }
    history.push(row);
    if (recorded === null || recorded < latest) continue;
    if (recorded > latest) candidates = [];
    latest = recorded;
    candidates.push(row);
  }
  let winner = candidates[0];
  if (candidates.length > 1) {
    const ranks = new Set<number>();
    for (const row of candidates) {
      const n = rank(row.sequence);
      if (n === null || ranks.has(n)) { review = true; break; }
      ranks.add(n);
      if (n > (rank(winner.sequence) ?? 0)) winner = row;
    }
  }
  return {
    ticket, history, review, count: review ? null : history.length,
    deadline: review ? null : timestamp(winner ? winner.due : original),
  };
}

export function extensionTotals(results: readonly ReturnType<typeof resolveDeadline>[]) {
  const ids = new Set(results.map(r => r.ticket));
  if (ids.size !== results.length) throw new Error('Duplicate ticket');
  return { tickets: results.length, withRows: results.filter(r => r.history.length).length,
    review: results.filter(r => r.review).length,
    verifiedEvents: results.reduce((sum,r) => sum + (r.count ?? 0),0) };
}

type Cycle = {
  completed: string;
  today: string;
  months?: number;
  hours?: number;
  completedMeter?: number | null;
  currentMeter?: number | null;
  meterChanged?: boolean;
};

// Calendar dates are local civil days in Vietnam. UTC arithmetic avoids host time zone drift.
function shiftMonths(day: string, interval: number) {
  const [year,month,d] = day.split('-').map(Number);
  const index = year * 12 + month - 1 + interval;
  const y = Math.floor(index / 12);
  if (y > 9999) throw new RangeError('Calendar overflow');
  const m = index % 12 + 1;
  const leap = y % 400 === 0 || (y % 4 === 0 && y % 100 !== 0);
  const last = [31,leap?29:28,31,30,31,30,31,31,30,31,30,31][m-1];
  return [String(y).padStart(4,'0'), String(m).padStart(2,'0'), String(Math.min(d,last)).padStart(2,'0')].join('-');
}

// Add the decimal readings as entered. Binary 0.1 + 0.2 otherwise misses a 0.3 threshold.
function meterSum(start: number, interval: number) {
  const parts = [start, interval].map(value => {
    const [digits, exponent = '0'] = String(value).split('e');
    const [whole, fraction = ''] = digits.split('.');
    return { units: BigInt(whole + fraction), power: Number(exponent) - fraction.length };
  });
  const power = Math.min(...parts.map(part => part.power));
  const total = parts.reduce((sum,p) => sum + p.units * 10n ** BigInt(p.power - power), 0n);
  return Number(String(total) + 'e' + power);
}

export function nextService(c: Cycle) {
  const {completed,today,months,hours,completedMeter:start,currentMeter:current} = c;
  if (!dateOnly(completed) || !dateOnly(today) || today < completed ||
      (months === undefined && hours === undefined) ||
      (months !== undefined && (!Number.isSafeInteger(months) || months <= 0)) ||
      (hours !== undefined && (!Number.isFinite(hours) || hours <= 0))) throw new RangeError('Invalid cycle');
  const date = months === undefined ? null : shiftMonths(completed,months);
  const byDate = date !== null && today >= date;
  let meter: number | null = null;
  let byHours = false;
  if (hours !== undefined && !c.meterChanged && typeof start === 'number' && typeof current === 'number'
      && Number.isFinite(start) && start >= 0 && Number.isFinite(current) && current >= start) {
    meter = meterSum(start, hours);
    if (!Number.isFinite(meter) || meter <= start) throw new RangeError('Meter overflow');
    byHours = current >= meter;
  }
  const confirmHours = hours !== undefined && meter === null;
  return { date, meter, byDate, byHours, confirmHours,
    status: byDate || byHours ? 'DUE' : confirmHours ? 'CONFIRM_HOURS' : 'NOT_DUE' };
}
