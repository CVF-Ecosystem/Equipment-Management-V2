// The answer of GET /v2/report, described once for the server that writes it and the page that shows it.
// Types only: the browser takes nothing of the server from this file.

export type ReportVehicle = { id: string; code: string; name: string | null; lifecycle: string };

// X02. A ticket behind the figures. State and assignee are those at the time of viewing.
export type ReportTicket = { id: string; equipment: string; code: string; description: string; state: string;
  openedMs: number; closedMs: number | null; assignee: string | null; work: string | null;
  // Closed without a time, or before it opened: always listed, in none of the four numbers.
  review: boolean };
export type ReportCounts = { carried: number; opened: number; closed: number; open: number };
export type ReportRepairRow = ReportCounts & { equipment: string; code: string; lifecycle: string;
  // Milliseconds with a closed ticket open, and with any ticket open up to atMs: overlapping stretches once in each,
  // so the difference is what the tickets still open add. Both null when a ticket needs reconciliation.
  timeMs: number | null; totalMs: number | null; pending: number; review: number };

export type ReportPoint = { day: string; atMs: number; value: string } | null;
export type ReportConfirmed = { day: string; fromDay: string; elapsed: string; current: string; reason: string;
  actor: string; recordedMs: number };
// X03. One stay of one vehicle at this site, from its book. book is null for a vehicle with nothing in the range.
export type ReportHoursRow = { equipment: string; code: string; lifecycle: string; book: string | null;
  stayMs: number | null; current: boolean; total: string | null; periods: number; closed: number;
  first: ReportPoint; last: ReportPoint; reasons: string[];
  // The periods without a figure: what the words for the reasons are chosen from.
  held: { day: string; reason: string | null; hours: null }[]; confirmed: ReportConfirmed[] };

// X04.
export type ReportSchedule = { id: string; equipment: string; code: string; system: string; job: string; kind: string;
  date: string | null; meter: number | null; currentMeter: number | null; linked: boolean;
  due: boolean; soon: boolean; confirm: boolean };
export type ReportDone = { equipment: string; code: string; system: string; kind: string; job: string; date: string;
  work: string; actor: string; atMs: number };

export type Report = {
  site: string; member: string; atMs: number; today: string; from: string; through: string;
  // The range had not ended at atMs: the figures run up to the time of viewing.
  partial: boolean;
  equipment: string | null; vehicles: ReportVehicle[]; names?: Record<string, string>;
  repairs: { rows: ReportRepairRow[]; totals: ReportCounts & { pending: number; review: number };
    // Active vehicles without any ticket, when no vehicle is chosen.
    idle: number; tickets: ReportTicket[] };
  // Left out altogether when the tables are not installed.
  hours?: { rows: ReportHoursRow[] };
  maintenance?: { thresholds: { days: number; hoursPercent: number }; schedules: ReportSchedule[]; done: ReportDone[] };
};
