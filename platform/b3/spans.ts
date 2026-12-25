// F12, shared by the history of a vehicle on screen and by the report (X02), in the browser and on the server.

export type Span = { state: string; openedMs?: number | null; closedMs?: number | null };

// Time with a closed ticket open inside [start, end): overlapping stretches count once, each is cut at both ends,
// and milliseconds are added before anything is rounded. Tickets still open are not counted. null when a closed
// ticket lacks a time or closes before it opened: a figure that needs reconciliation is not given.
export function openTime(rows: readonly Span[], start: number, end: number) {
  const spans: [number, number][] = [];
  for (const row of rows) {
    if (row.state !== 'CLOSED') continue;
    const a = row.openedMs, b = row.closedMs;
    if (a == null || b == null || !Number.isSafeInteger(a) || !Number.isSafeInteger(b) || b < a) return null;
    if (b > start && a < end) spans.push([Math.max(start, a), Math.min(end, b)]);
  }
  let total = 0, last = -Infinity;
  for (const [a, b] of spans.sort((x, y) => x[0] - y[0])) {
    total += Math.max(0, b - Math.max(a, last));
    last = Math.max(last, b);
  }
  return total;
}
