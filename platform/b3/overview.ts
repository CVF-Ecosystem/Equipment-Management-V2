import type { PoolClient } from 'pg';
import { cycleColumns, getDue, presentBook, vietnamDate } from './cycle';
import type { User } from './http';
import { ensureSessionCurrent } from './identity';
import { currentDeadline, planColumns } from './plan';
import { now } from './runtime';

// V04. Test assumptions, shown beside the figures until the owner settles them.
export const SOON = { days: 30, hoursPercent: 10 };

type Ticket = Parameters<typeof currentDeadline>[0] & {
  code: string; description: string; state: string; assignee: string | null; name: string | null;
};
export type Schedule = Parameters<typeof getDue>[0] & {
  id: string; code: string; system: string; job: string; kind: string; repairId: string | null;
};
type Request = { id: string; code: string; kind: 'TRANSFER' | 'RETIRE'; from: string; to: string | null };
type Reconcile = { id: string; code: string; conflicts: number; meter: boolean; marks: number; proposals: number };
type Installed = { plan: boolean; cycle: boolean; life: boolean; checklist: boolean };

function addDays(day: string, days: number) {
  return new Date(Date.parse(day + 'T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10);
}

// Not due yet, but close by the calendar or by the meter. Meter figures are compared in whole hundredths,
// against the full interval of the schedule, not against what was left when the hours were confirmed.
function soon(schedule: Schedule, due: ReturnType<typeof getDue>, today: string) {
  if (due.status === 'DUE') return false;
  const byDate = due.date !== null && due.date > today && due.date <= addDays(today, SOON.days);
  if (byDate) return true;
  if (schedule.hours === null || due.meter === null || schedule.currentMeter === null) return false;
  const left = Math.round(due.meter * 100) - Math.round(schedule.currentMeter * 100);
  return left * 100 <= Math.round(schedule.hours * 100) * SOON.hoursPercent;
}

// X04. Where one schedule of an active vehicle stands today, for the overview and the report alike. The three
// groups are not exclusive: a schedule may wait for its hours to be confirmed and be due by date.
export function standing(schedule: Schedule, today: string) {
  const due = getDue(schedule, today);
  const { id, code, system, job, kind, currentMeter, repairId } = schedule;
  return { due: due.status === 'DUE', soon: soon(schedule, due, today), confirm: due.confirmHours,
    row: { id, code, system, job, kind, date: due.date, meter: due.meter, currentMeter, linked: repairId !== null } };
}

// The manager's figures and the rows behind them, all from one moment of the data and one server time.
// The parts whose tables are not installed are left out altogether rather than counted as zero.
export async function managerOverview(db: PoolClient, user: User, installed: Installed) {
  const atMs = now();
  const today = vietnamDate(atMs);
  // One statement on purpose: at READ COMMITTED, separate queries would see different moments.
  const { rows: [data] } = await db.query<{ tickets: Ticket[]; schedules?: Schedule[]; requests?: Request[];
    reconcile?: Reconcile[] }>(`
    SELECT COALESCE((SELECT jsonb_agg(to_jsonb(t) - 'opened' ORDER BY t.opened, t.id) FROM (
      SELECT r.id, e.code, r.description, r.state, r.assignee, r.opened_ms AS opened,
        (SELECT to_jsonb(m)->>'display_name' FROM employee m
          WHERE m.site = r.site AND m.member_id = r.assignee) AS name
        ${installed.plan ? `, ${planColumns}` : ''}
      FROM repair r JOIN equipment e ON (e.site, e.id) = (r.site, r.equipment)
      ${installed.plan ? 'LEFT JOIN repair_plan p ON (p.site, p.repair_id) = (r.site, r.id)' : ''}
      WHERE r.site = $1 AND r.state <> 'CLOSED'
    ) t), '[]'::jsonb) AS tickets
    ${installed.cycle ? `, COALESCE((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.code, s.system, s.kind, s.id) FROM (
      SELECT ${cycleColumns}, e.code FROM maintenance_cycle c
      JOIN equipment e ON (e.site, e.id) = (c.site, c.equipment)
      WHERE c.site = $1 AND e.lifecycle = 'ACTIVE'
    ) s), '[]'::jsonb) AS schedules` : ''}
    ${installed.life ? `, COALESCE((SELECT jsonb_agg(to_jsonb(w) ORDER BY w.code, w.id) FROM (
      SELECT q.id, e.code, q.kind, q.source AS "from", q.target AS "to" FROM life_request q
      JOIN equipment e ON (e.site, e.id) = (q.source, q.equipment)
      WHERE q.status = 'PENDING' AND (q.source = $1 OR q.target = $1)
    ) w), '[]'::jsonb) AS requests` : ''}
    ${installed.checklist ? `, COALESCE((SELECT jsonb_agg(to_jsonb(n) ORDER BY n.code, n.id) FROM (
      SELECT e.id, e.code, b.conflicts, b.meter, b.marks, b.proposals FROM checklist_book b
      JOIN equipment e ON (e.site, e.id) = (b.site, b.equipment)
      WHERE b.site = $1 AND e.lifecycle = 'ACTIVE' AND b.review AND ${presentBook}
    ) n), '[]'::jsonb) AS reconcile` : ''}`, [user.site]);
  // The statement may have waited: the sign-in must still be good when the figures leave.
  await ensureSessionCurrent(db, user);

  const names: Record<string, string> = {};
  const tickets = data.tickets.map(ticket => {
    if (ticket.assignee && ticket.name) names[ticket.assignee] = ticket.name;
    const { deadline, review } = installed.plan ? currentDeadline(ticket) : { deadline: null, review: false };
    const { id, code, description, state, assignee } = ticket;
    return { id, code, description, state, assignee, dueMs: deadline, review };
  });
  const schedules = (data.schedules ?? []).map(schedule => standing(schedule, today));
  const requests = data.requests ?? [];
  // A transfer is decided by the site it goes to, a retirement by the site that holds the vehicle.
  const mine = (request: Request) => (request.kind === 'TRANSFER' ? request.to : request.from) === user.site;

  const groups = {
    waiting: tickets.filter(ticket => ticket.state === 'REPORTED'),
    working: tickets.filter(ticket => ticket.state === 'ASSIGNED'),
    ...(installed.plan && {
      // At the deadline itself a ticket is not late yet. One without a deadline never is.
      overdue: tickets.filter(ticket => ticket.dueMs !== null && atMs > ticket.dueMs)
        .sort((a, b) => a.dueMs! - b.dueMs!),
      review: tickets.filter(ticket => ticket.review),
    }),
    ...(installed.cycle && {
      due: schedules.filter(item => item.due).map(item => item.row),
      soon: schedules.filter(item => item.soon).map(item => item.row),
      confirm: schedules.filter(item => item.confirm).map(item => item.row),
    }),
    ...(installed.life && {
      approve: requests.filter(mine),
      sent: requests.filter(request => request.kind === 'TRANSFER' && request.from === user.site),
    }),
    // W04. Vehicles whose checklist figures wait for a manager.
    ...(installed.checklist && { reconcile: data.reconcile ?? [] }),
  };
  return { atMs, today, thresholds: SOON, groups, ...(Object.keys(names).length > 0 && { names }) };
}
