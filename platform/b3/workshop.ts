import type { PoolClient } from 'pg';
import type { User } from './http';
import { memberNames } from './names';

export async function workshopOverview(
  db: PoolClient, user: User, journalInstalled: boolean, reassignInstalled: boolean, inputInstalled: boolean,
) {
  const item = `to_jsonb(i) - 'opened_ms' - 'closed_ms'`;
  const journalItem = `${item} || jsonb_build_object('openedMs', i.opened_ms, 'notes', COALESCE((
    SELECT jsonb_agg(jsonb_build_object('id', n.id, 'actor', n.actor, 'atMs', n.at_ms, 'text', n.text)
      ORDER BY n.at_ms, n.sequence_no)
    FROM repair_note n WHERE n.site = $1 AND n.repair_id = i.id
  ), '[]'::jsonb))`;
  const base = journalInstalled ? journalItem : item;
  // Who handed the ticket to whom, and why. Only reassignment events carry these.
  const manager = user.role === 'MANAGER';
  const handover = reassignInstalled ? `|| CASE WHEN ev.action = 'REASSIGN' THEN jsonb_build_object(
          'reason', ev.reason, 'previous', ev.previous_assignee, 'assignee', ev.assignee,
          'previousName', (SELECT to_jsonb(p)->>'display_name' FROM employee p
            WHERE p.site = ev.site AND p.member_id = ev.previous_assignee),
          'assigneeName', (SELECT to_jsonb(n)->>'display_name' FROM employee n
            WHERE n.site = ev.site AND n.member_id = ev.assignee)) ELSE '{}'::jsonb END` : '';
  // Use the immutable actor id and, when available, today's catalog label.
  const history = manager ? ` || jsonb_build_object(
    'openedMs', i.opened_ms, 'closedMs', i.closed_ms,
    'events', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('action', ev.action, 'actor', ev.actor,
        'name', to_jsonb(emp)->>'display_name', 'atMs', ev.occurred_ms,
        'version', ev.version) ${handover} ORDER BY ev.version)
      FROM event ev
      LEFT JOIN employee emp ON emp.site = ev.site AND emp.member_id = ev.actor
      WHERE ev.site = $1 AND ev.repair_id = i.id
    ), '[]'::jsonb))` : '';
  const photoIds = inputInstalled ? `, COALESCE(p.ids, '{}') AS "photoIds"` : '';
  // Keep the queue and vehicle counts on the same PostgreSQL statement snapshot.
  const { rows: [overview] } = await db.query(`
    WITH photo_counts AS (
      SELECT repair_id, count(*)::integer AS photos, array_agg(id ORDER BY id) AS ids
      FROM photo WHERE site = $1 AND repair_id IS NOT NULL
      GROUP BY repair_id
    ), repair_items AS (
      SELECT r.id, r.equipment, e.code, r.description, r.assignee, r.state,
        r.version, r.work, COALESCE(p.photos, 0) AS photos, r.opened_ms, r.closed_ms ${photoIds}
      FROM repair r
      JOIN equipment e ON (e.site, e.id) = (r.site, r.equipment)
      LEFT JOIN photo_counts p ON p.repair_id = r.id
      WHERE r.site = $1
        AND ($2::boolean OR (r.assignee = $3 AND e.lifecycle = 'ACTIVE'))
    ), asset_counts AS (
      SELECT e.id, e.code, count(r.id)::integer AS open
      FROM equipment e
      LEFT JOIN repair r ON (r.site, r.equipment) = (e.site, e.id) AND r.state <> 'CLOSED'
      WHERE $2 AND e.site = $1 AND e.lifecycle = 'ACTIVE'
      GROUP BY e.id, e.code
    )
    SELECT COALESCE((
      SELECT jsonb_agg(${base}${history} ORDER BY i.opened_ms DESC, i.id)
      FROM repair_items i
    ), '[]'::jsonb) AS items,
    COALESCE((
      SELECT jsonb_agg(to_jsonb(a) || jsonb_build_object(
        'status', CASE WHEN a.open > 0 THEN 'OPEN' ELSE 'CHECK_RELEASE' END
      ) ORDER BY a.code, a.id)
      FROM asset_counts a
    ), '[]'::jsonb) AS assets,
    COALESCE((
      SELECT array_agg(m.id ORDER BY m.id)
      FROM member m
      JOIN employee e ON (e.site, e.id) = (m.site, m.employee)
      JOIN account a ON (a.site, a.member) = (m.site, m.id)
      WHERE $2 AND m.site = $1 AND m.role = 'TECH' AND m.active AND e.active
    ), ARRAY[]::text[]) AS technicians`, [user.site, manager, user.member]);
  // Only people the caller already sees here by their id: assignees, note writers and, for the manager,
  // technicians to choose from and those in a ticket's history. A technician's list of choices is empty.
  type Item = { assignee: string | null; notes?: { actor: string }[];
    events?: { actor: string; previous?: string; assignee?: string }[] };
  const names = await memberNames(db, user.site, [...overview.technicians, ...(overview.items as Item[]).flatMap(item => [
    item.assignee, ...(item.notes ?? []).map(note => note.actor),
    ...(item.events ?? []).flatMap(event => [event.actor, event.previous, event.assignee]),
  ])]);
  return { ...overview, ...names, ...(manager && reassignInstalled && { reassign: true }) };
}
